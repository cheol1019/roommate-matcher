import { NextResponse, type NextRequest } from "next/server";
import {
  CURRENT_SEMESTER,
  DEFAULT_TRAIT_WEIGHTS,
  getPreviousSemester,
  getSurveyDeadlineInfo,
} from "@/lib/constants/domain";
import {
  calculateFinalTraitScores,
  calculateRawTraitScores,
  deduplicateLatestReviewsByReviewer,
} from "@/lib/domain/scoring";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import { surveySubmitSchema } from "@/lib/survey/validators";
import type {
  RoommateReviewRow,
  SurveyQuestionRow,
  SurveyResponseRow,
  UserProfileRow,
  UserWeightRow,
} from "@/types/database";
import type { GenderType, MatchingStatus, UserRole } from "@/types/domain";

export async function GET() {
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

    const [
      { data: profileUser, error: userError },
      { data: questions, error: questionsError },
      { data: responses },
      { data: weightRow },
      { data: userProfile },
    ] = await Promise.all([
      supabase
        .from("users")
        .select("id, name, gender, is_smoker, role, matching_status, is_active")
        .eq("id", user.id)
        .maybeSingle<{
          id: string;
          name: string;
          gender: GenderType | null;
          is_smoker: boolean;
          role: UserRole;
          matching_status: MatchingStatus;
          is_active: boolean;
        }>(),
      supabase
        .from("survey_questions")
        .select("*")
        .eq("is_active", true)
        .order("display_order", { ascending: true })
        .returns<SurveyQuestionRow[]>(),
      supabase
        .from("survey_responses")
        .select("question_id, selected_value, score")
        .eq("user_id", user.id)
        .eq("semester", CURRENT_SEMESTER)
        .returns<Pick<SurveyResponseRow, "question_id" | "selected_value" | "score">[]>(),
      supabase
        .from("user_weights")
        .select("sleep_weight, clean_weight, noise_weight, active_weight, temp_weight")
        .eq("user_id", user.id)
        .maybeSingle<
          Pick<
            UserWeightRow,
            | "sleep_weight"
            | "clean_weight"
            | "noise_weight"
            | "active_weight"
            | "temp_weight"
          >
        >(),
      supabase
        .from("user_profiles")
        .select("*")
        .eq("user_id", user.id)
        .eq("semester", CURRENT_SEMESTER)
        .maybeSingle<UserProfileRow>(),
    ]);

    if (userError || !profileUser) {
      return NextResponse.json(
        { message: "사용자 프로필 정보를 불러오지 못했습니다." },
        { status: 404 }
      );
    }

    if (questionsError) {
      return NextResponse.json(
        { message: "설문 문항을 불러오는 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    const answerMap: Record<string, number> = {};
    (responses ?? []).forEach((row) => {
      answerMap[row.question_id] = row.selected_value;
    });

    return NextResponse.json(
      {
        semester: CURRENT_SEMESTER,
        deadline: getSurveyDeadlineInfo(),
        user: {
          name: profileUser.name,
          gender: profileUser.gender ?? "MALE",
          isSmoker: profileUser.is_smoker,
          matchingStatus: profileUser.matching_status,
        },
        questions: questions ?? [],
        answers: answerMap,
        weights: weightRow ?? DEFAULT_TRAIT_WEIGHTS,
        bio: userProfile?.bio ?? "",
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { message: "설문 데이터를 불러오는 중 서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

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
    const parsed = surveySubmitSchema.safeParse(body);

    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message ?? "설문 입력값을 다시 확인해 주세요.";
      return NextResponse.json(
        {
          message: firstError,
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { gender, isSmoker, answers, weights, bio } = parsed.data;

    // 1. 현재 사용자 권한/상태 조회
    const { data: currentUser, error: userError } = await supabase
      .from("users")
      .select("role, matching_status, is_active")
      .eq("id", user.id)
      .maybeSingle<{
        role: UserRole;
        matching_status: MatchingStatus;
        is_active: boolean;
      }>();

    if (userError || !currentUser) {
      return NextResponse.json(
        { message: "사용자 정보를 확인할 수 없습니다." },
        { status: 404 }
      );
    }

    if (currentUser.role !== "STUDENT" || !currentUser.is_active) {
      return NextResponse.json(
        { message: "재학생 활성 계정만 생활 습관 설문을 제출할 수 있습니다." },
        { status: 403 }
      );
    }

    // 2. 활성 설문 문항 조회 및 전체 문항 응답 유효성 검증
    const { data: questions, error: questionsError } = await supabase
      .from("survey_questions")
      .select("*")
      .eq("is_active", true)
      .order("display_order", { ascending: true })
      .returns<SurveyQuestionRow[]>();

    if (questionsError || !questions || questions.length === 0) {
      return NextResponse.json(
        {
          message:
            "활성화된 설문 문항을 찾을 수 없습니다. 관리자에게 문의해 주세요.",
        },
        { status: 500 }
      );
    }

    for (const question of questions) {
      const selectedValue = answers[question.id];
      if (typeof selectedValue !== "number") {
        return NextResponse.json(
          {
            message: `응답하지 않은 문항이 있습니다: "${question.question_text}"`,
          },
          { status: 400 }
        );
      }

      const validOption = question.options.some(
        (opt) => opt.value === selectedValue
      );
      if (!validOption) {
        return NextResponse.json(
          {
            message: `유효하지 않은 선택지가 포함되어 있습니다: "${question.question_text}"`,
          },
          { status: 400 }
        );
      }
    }

    // 3. 5대 영역 원점수 계산 (소음 영역은 소음 민감도 + 실내 통화 빈도 평균)
    const { rawScores, resolvedResponses } = calculateRawTraitScores(
      questions,
      answers
    );

    // 4. 직전 학기 룸메이트 정량 평점 조회 (동일 작성자 중복 시 최신 1건만 반영)
    const previousSemester = getPreviousSemester(CURRENT_SEMESTER);
    const { data: prevReviews } = await supabase
      .from("roommate_reviews")
      .select(
        "reviewer_id, sleep_score, clean_score, noise_score, active_score, temp_score, created_at, updated_at"
      )
      .eq("reviewee_id", user.id)
      .eq("semester", previousSemester)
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
      >();

    const latestPrevReviews = deduplicateLatestReviewsByReviewer(
      prevReviews ?? []
    );

    const { finalScores, reviewApplied } = calculateFinalTraitScores(
      rawScores,
      latestPrevReviews
    );

    // 5. survey_responses 저장 (upsert)
    const responseRows = resolvedResponses.map((item) => ({
      user_id: user.id,
      question_id: item.questionId,
      semester: CURRENT_SEMESTER,
      selected_value: item.selectedValue,
      score: item.score,
    }));

    const { error: responseUpsertError } = await supabase
      .from("survey_responses")
      .upsert(responseRows, {
        onConflict: "user_id,question_id,semester",
      });

    if (responseUpsertError) {
      return NextResponse.json(
        { message: "설문 응답 저장 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    // 6. user_weights 저장 (합계 100% 제약 검증 포함)
    const { error: weightUpsertError } = await supabase
      .from("user_weights")
      .upsert(
        {
          user_id: user.id,
          sleep_weight: weights.sleep_weight,
          clean_weight: weights.clean_weight,
          noise_weight: weights.noise_weight,
          active_weight: weights.active_weight,
          temp_weight: weights.temp_weight,
        },
        { onConflict: "user_id" }
      );

    if (weightUpsertError) {
      return NextResponse.json(
        {
          message:
            "가중치 저장 중 오류가 발생했습니다. 5대 영역 합계가 100%인지 확인해 주세요.",
        },
        { status: 500 }
      );
    }

    // 7. user_profiles 저장 (원점수 + 보정 최종점수 + 한 줄 자기소개)
    const { error: profileUpsertError } = await supabase
      .from("user_profiles")
      .upsert(
        {
          user_id: user.id,
          semester: CURRENT_SEMESTER,
          raw_sleep: rawScores.sleep,
          raw_clean: rawScores.clean,
          raw_noise: rawScores.noise,
          raw_active: rawScores.active,
          raw_temp: rawScores.temp,
          final_sleep: finalScores.sleep,
          final_clean: finalScores.clean,
          final_noise: finalScores.noise,
          final_active: finalScores.active,
          final_temp: finalScores.temp,
          review_applied: reviewApplied,
          source_review_semester: reviewApplied ? previousSemester : null,
          bio: bio || null,
        },
        { onConflict: "user_id,semester" }
      );

    if (profileUpsertError) {
      return NextResponse.json(
        { message: "성향 프로필 점수 저장 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    // 8. users 하드 필터(성별/흡연 여부) 및 매칭 상태 갱신
    //    SURVEY_PENDING → MATCHING_READY 전환 (이미 신청 진행중/확정 상태라면 상태 유지)
    const nextStatus: MatchingStatus =
      currentUser.matching_status === "SURVEY_PENDING"
        ? "MATCHING_READY"
        : currentUser.matching_status;

    const { error: userUpdateError } = await supabase
      .from("users")
      .update({
        gender,
        is_smoker: isSmoker,
        matching_status: nextStatus,
      })
      .eq("id", user.id);

    if (userUpdateError) {
      return NextResponse.json(
        { message: "회원 기본 매칭 조건 업데이트 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        message:
          "생활 습관 설문과 5대 영역 가중치가 저장되었습니다. 대시보드로 이동합니다.",
        redirectTo: "/dashboard",
        semester: CURRENT_SEMESTER,
        rawScores,
        finalScores,
        reviewApplied,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { message: "설문 저장 처리 중 서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
