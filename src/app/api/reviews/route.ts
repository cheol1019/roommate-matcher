import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { getNextSemester } from "@/lib/constants/domain";
import {
  calculateFinalTraitScores,
  deduplicateLatestReviewsByReviewer,
  extractRawScores,
  rating5ToScore100,
} from "@/lib/domain/scoring";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import type {
  MatchResultRow,
  RoommateReviewRow,
  UserProfileRow,
} from "@/types/database";

const ratingField = z
  .number({ invalid_type_error: "평점은 1~5 사이의 숫자로 선택해 주세요." })
  .int("평점은 1~5 정수로 선택해 주세요.")
  .min(1, "최소 1점 이상 선택해 주세요.")
  .max(5, "최대 5점까지 선택할 수 있습니다.");

const reviewSubmitSchema = z.object({
  matchResultId: z.string().uuid("올바른 매칭 결과 ID가 아닙니다."),
  sleepRating: ratingField,
  cleanRating: ratingField,
  noiseRating: ratingField,
  activeRating: ratingField,
  tempRating: ratingField,
  comment: z
    .string()
    .trim()
    .max(500, "텍스트 리뷰는 500자 이내로 입력해 주세요.")
    .optional()
    .default(""),
});

export async function POST(request: NextRequest) {
  try {
    if (!hasSupabaseEnv()) {
      return NextResponse.json(
        {
          message:
            "Supabase 환경변수가 설정되지 않았습니다. .env.local 파일을 확인해 주세요.",
        },
        { status: 500 }
      );
    }

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { message: "로그인이 필요한 기능입니다." },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = reviewSubmitSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          message:
            parsed.error.issues[0]?.message ?? "리뷰 입력값을 확인해 주세요.",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const {
      matchResultId,
      sleepRating,
      cleanRating,
      noiseRating,
      activeRating,
      tempRating,
      comment,
    } = parsed.data;

    // 1. 본인이 참여한 확정 매칭인지 검증
    const { data: matchRow, error: matchError } = await supabase
      .from("match_results")
      .select("*")
      .eq("id", matchResultId)
      .or(`user_a_id.eq.${user.id},user_b_id.eq.${user.id}`)
      .maybeSingle<MatchResultRow>();

    if (matchError || !matchRow) {
      return NextResponse.json(
        {
          message:
            "확정된 본인의 룸메이트 매칭 내역에서만 리뷰를 작성할 수 있습니다.",
        },
        { status: 404 }
      );
    }

    const revieweeId =
      matchRow.user_a_id === user.id ? matchRow.user_b_id : matchRow.user_a_id;

    // 2. 1~5점 평점을 0~100점 스케일로 변환하여 roommate_reviews 저장(upsert)
    //    동일 작성자가 같은 학기·대상에게 다시 작성하면 최신 작성본으로 덮어쓰고 updated_at 갱신
    const nowIso = new Date().toISOString();
    const { data: savedReview, error: upsertError } = await supabase
      .from("roommate_reviews")
      .upsert(
        {
          match_result_id: matchRow.id,
          semester: matchRow.semester,
          reviewer_id: user.id,
          reviewee_id: revieweeId,
          sleep_score: rating5ToScore100(sleepRating),
          clean_score: rating5ToScore100(cleanRating),
          noise_score: rating5ToScore100(noiseRating),
          active_score: rating5ToScore100(activeRating),
          temp_score: rating5ToScore100(tempRating),
          comment: comment || null,
          updated_at: nowIso,
        },
        { onConflict: "semester,reviewer_id,reviewee_id" }
      )
      .select("*")
      .single<RoommateReviewRow>();

    if (upsertError || !savedReview) {
      return NextResponse.json(
        { message: "룸메이트 리뷰 저장 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    // 3. 상대방(reviewee)의 다음 학기 user_profiles가 이미 존재한다면
    //    본인 설문 원점수(70%) + 직전 학기 룸메이트 평점(30%) 공식으로 즉시 재계산 반영
    let nextProfileRecalculated = false;
    const nextSemester = getNextSemester(matchRow.semester);

    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const adminClient = createSupabaseAdminClient();
      const [{ data: nextProfile }, { data: semesterReviews }] =
        await Promise.all([
          adminClient
            .from("user_profiles")
            .select("*")
            .eq("user_id", revieweeId)
            .eq("semester", nextSemester)
            .maybeSingle<UserProfileRow>(),
          adminClient
            .from("roommate_reviews")
            .select(
              "reviewer_id, sleep_score, clean_score, noise_score, active_score, temp_score, created_at, updated_at"
            )
            .eq("reviewee_id", revieweeId)
            .eq("semester", matchRow.semester)
            .returns<
              Pick<
                RoommateReviewRow,
                | "reviewer_id"
                | "sleep_score"
                | "clean_score"
                | "noise_score"
                | "active_score"
                | "temp_score"
                | "created_at"
                | "updated_at"
              >[]
            >(),
        ]);

      const latestSemesterReviews = deduplicateLatestReviewsByReviewer(
        semesterReviews ?? []
      );

      if (nextProfile && latestSemesterReviews.length > 0) {
        const rawScores = extractRawScores(nextProfile);
        const { finalScores, reviewApplied } = calculateFinalTraitScores(
          rawScores,
          latestSemesterReviews
        );

        const { error: recalcError } = await adminClient
          .from("user_profiles")
          .update({
            final_sleep: finalScores.sleep,
            final_clean: finalScores.clean,
            final_noise: finalScores.noise,
            final_active: finalScores.active,
            final_temp: finalScores.temp,
            review_applied: reviewApplied,
            source_review_semester: matchRow.semester,
          })
          .eq("id", nextProfile.id);

        if (!recalcError) {
          nextProfileRecalculated = true;
        }
      }
    }

    return NextResponse.json(
      {
        message: nextProfileRecalculated
          ? `룸메이트 리뷰가 저장되었으며, 상대방의 ${nextSemester}학기 성향 점수(설문 70% + 직전 학기 평점 30%)에 즉시 반영되었습니다.`
          : `룸메이트 리뷰가 저장되었습니다. 상대방의 다음 학기(${nextSemester}) 성향 프로필 계산 시 30% 비율로 자동 반영됩니다.`,
        review: savedReview,
        nextProfileRecalculated,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { message: "리뷰 저장 중 서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
