import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import {
  DEMO_FEEDBACK_SAMPLES,
  DEMO_STUDENT2_PREV_REVIEWS,
  DEMO_STUDENTS_SPEC,
  type DemoStudentSpec,
} from "@/lib/admin/demo-seed-data";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { CURRENT_SEMESTER, getPreviousSemester } from "@/lib/constants/domain";
import {
  calculateCompatibility,
  calculateFinalTraitScores,
  calculateRawTraitScores,
  deduplicateLatestReviewsByReviewer,
} from "@/lib/domain/scoring";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type {
  RoommateReviewRow,
  SurveyQuestionRow,
  UserRow,
} from "@/types/database";
import type { TraitScores } from "@/types/domain";

const resetRequestSchema = z.object({
  mode: z.enum(["FULL_RESET", "DEMO_RESEED"], {
    errorMap: () => ({
      message: "올바른 초기화 모드(FULL_RESET 또는 DEMO_RESEED)를 선택해 주세요.",
    }),
  }),
});

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminApi();
    if (!auth.ok) return auth.response;

    const body = await request.json().catch(() => null);
    const parsed = resetRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          message:
            parsed.error.issues[0]?.message ?? "요청 형식이 올바르지 않습니다.",
        },
        { status: 400 }
      );
    }

    const { mode } = parsed.data;
    const { db, hasServiceRole } = auth;
    const previousSemester = getPreviousSemester(CURRENT_SEMESTER);

    // 1. 전체 학생 ID 조회
    const { data: studentRows, error: studentsErr } = await db
      .from("users")
      .select("id, email")
      .eq("role", "STUDENT")
      .returns<Pick<UserRow, "id" | "email">[]>();

    if (studentsErr) {
      return NextResponse.json(
        { message: "학생 계정 목록 조회 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    const allStudents = studentRows ?? [];
    const studentIds = allStudents.map((s) => s.id);

    // 2. 현재 학기(CURRENT_SEMESTER) 데이터 정리
    //    (users 계정, email_verified, survey_questions, 직전 학기 roommate_reviews/match_results 유지)
    const [
      { error: delReqErr },
      { error: delResErr },
      { error: delRespErr },
      { error: delProfErr },
    ] = await Promise.all([
      db.from("match_requests").delete().eq("semester", CURRENT_SEMESTER),
      db.from("match_results").delete().eq("semester", CURRENT_SEMESTER),
      db.from("survey_responses").delete().eq("semester", CURRENT_SEMESTER),
      db.from("user_profiles").delete().eq("semester", CURRENT_SEMESTER),
    ]);

    if (delReqErr || delResErr || delRespErr || delProfErr) {
      return NextResponse.json(
        { message: "현재 학기 매칭 및 설문 데이터 삭제 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    if (studentIds.length > 0) {
      const { error: delWeightErr } = await db
        .from("user_weights")
        .delete()
        .in("user_id", studentIds);

      if (delWeightErr) {
        return NextResponse.json(
          { message: "학생 가중치 데이터 삭제 중 오류가 발생했습니다." },
          { status: 500 }
        );
      }

      const { error: resetStatusErr } = await db
        .from("users")
        .update({ matching_status: "SURVEY_PENDING" })
        .eq("role", "STUDENT");

      if (resetStatusErr) {
        return NextResponse.json(
          { message: "학생 매칭 상태 초기화 중 오류가 발생했습니다." },
          { status: 500 }
        );
      }
    }

    if (mode === "FULL_RESET") {
      return NextResponse.json(
        {
          mode: "FULL_RESET",
          semester: CURRENT_SEMESTER,
          resetStudentsCount: studentIds.length,
          message: `${CURRENT_SEMESTER}학기 완전 초기화가 완료되었습니다. 학생 ${studentIds.length}명의 상태가 설문 미완료(SURVEY_PENDING)로 전환되었으며 계정·인증·설문 문항·직전 학기 리뷰는 유지되었습니다.`,
        },
        { status: 200 }
      );
    }

    // =========================================================================
    // 3. DEMO_RESEED: 시연용 데모 데이터 복구 (student1~student8 + 리뷰 + 신청 + 피드백)
    // =========================================================================
    const { data: questions, error: qError } = await db
      .from("survey_questions")
      .select("*")
      .eq("is_active", true)
      .order("display_order", { ascending: true })
      .returns<SurveyQuestionRow[]>();

    if (qError || !questions || questions.length === 0) {
      return NextResponse.json(
        {
          message:
            "활성화된 설문 문항(survey_questions)이 없어 데모 데이터를 복구할 수 없습니다.",
        },
        { status: 400 }
      );
    }

    const questionByCode = new Map(questions.map((q) => [q.code, q]));
    const requiredCodes = [
      "SLEEP_TIME",
      "CLEAN_CYCLE",
      "NOISE_SENSITIVITY",
      "NOISE_CALL_FREQ",
      "ACTIVE_TIME",
      "TEMP_PREFERENCE",
    ];
    for (const code of requiredCodes) {
      if (!questionByCode.has(code)) {
        return NextResponse.json(
          {
            message: `필수 기본 설문 문항(${code})이 비활성화되었거나 존재하지 않습니다. 설문 문항 관리에서 먼저 활성화해 주세요.`,
          },
          { status: 400 }
        );
      }
    }

    // 이메일별 학생 ID 매핑 (없는 데모 계정은 Service Role Key가 있으면 자동 생성)
    const idByEmail = new Map<string, string>(
      allStudents.map((s) => [s.email.toLowerCase(), s.id])
    );

    const demoIdByKey: Partial<Record<DemoStudentSpec["key"], string>> = {};
    const adminAuthClient = hasServiceRole ? createSupabaseAdminClient() : null;

    for (const spec of DEMO_STUDENTS_SPEC) {
      const email = spec.email.toLowerCase();
      let uid = idByEmail.get(email);

      if (!uid && adminAuthClient) {
        const { data: created, error: createErr } =
          await adminAuthClient.auth.admin.createUser({
            email,
            password: "Test1234!",
            email_confirm: true,
            user_metadata: {
              name: spec.name,
              student_id: spec.student_id,
              department: spec.department,
              gender: spec.gender,
              is_smoker: spec.is_smoker,
              role: "STUDENT",
            },
          });

        if (!createErr && created.user) {
          uid = created.user.id;
        }
      }

      if (!uid) {
        return NextResponse.json(
          {
            message: `시연용 학생 계정(${spec.email})을 찾을 수 없습니다. scripts/seed.mjs를 먼저 실행하거나 SUPABASE_SERVICE_ROLE_KEY를 설정해 주세요.`,
          },
          { status: 400 }
        );
      }

      await db.from("users").upsert(
        {
          id: uid,
          email,
          name: spec.name,
          student_id: spec.student_id,
          department: spec.department,
          gender: spec.gender,
          is_smoker: spec.is_smoker,
          role: "STUDENT",
          matching_status: spec.matching_status,
          email_verified: true,
          is_active: true,
        },
        { onConflict: "id" }
      );

      demoIdByKey[spec.key] = uid;
    }

    // test@dsu.ac.kr 계정이 존재하면 인증·활성·SURVEY_PENDING 유지
    const testStudentId = idByEmail.get("test@dsu.ac.kr");
    if (testStudentId) {
      await db
        .from("users")
        .update({
          matching_status: "SURVEY_PENDING",
          email_verified: true,
          is_active: true,
        })
        .eq("id", testStudentId);
    }

    // 직전 학기 student2 확정 매칭 + 리뷰 2건 보장
    const s2Id = demoIdByKey.student2!;
    const s4Id = demoIdByKey.student4!;
    const [prevUserA, prevUserB] = s2Id < s4Id ? [s2Id, s4Id] : [s4Id, s2Id];

    let prevMatchId: string | undefined;
    const { data: existingPrevMatch } = await db
      .from("match_results")
      .select("id")
      .eq("semester", previousSemester)
      .or(`user_a_id.eq.${s2Id},user_b_id.eq.${s2Id}`)
      .maybeSingle<{ id: string }>();

    if (existingPrevMatch) {
      prevMatchId = existingPrevMatch.id;
    } else {
      const { data: insertedPrevMatch } = await db
        .from("match_results")
        .insert({
          semester: previousSemester,
          user_a_id: prevUserA,
          user_b_id: prevUserB,
          match_type: "STUDENT_REQUEST",
          compatibility_score: 88.5,
          room_number: "글로벌빌리지 408호",
        })
        .select("id")
        .single<{ id: string }>();
      prevMatchId = insertedPrevMatch?.id;
    }

    if (prevMatchId) {
      const nowIso = new Date().toISOString();
      const reviewPayload = DEMO_STUDENT2_PREV_REVIEWS.map((rev) => ({
        match_result_id: prevMatchId,
        semester: previousSemester,
        reviewer_id: demoIdByKey[rev.reviewerKey]!,
        reviewee_id: s2Id,
        sleep_score: rev.sleep_score,
        clean_score: rev.clean_score,
        noise_score: rev.noise_score,
        active_score: rev.active_score,
        temp_score: rev.temp_score,
        comment: rev.comment,
        updated_at: nowIso,
      }));

      await db.from("roommate_reviews").upsert(reviewPayload, {
        onConflict: "semester,reviewer_id,reviewee_id",
      });
    }

    // 8명 설문 응답 · 가중치(100%) · 성향 프로필 복구
    const computedFinalScores: Partial<Record<DemoStudentSpec["key"], TraitScores>> =
      {};

    for (const spec of DEMO_STUDENTS_SPEC) {
      const uid = demoIdByKey[spec.key]!;
      const answerByQuestionId: Record<string, number> = {};

      for (const [code, selectedVal] of Object.entries(spec.answers)) {
        const q = questionByCode.get(code)!;
        answerByQuestionId[q.id] = selectedVal;
      }

      const { rawScores, resolvedResponses } = calculateRawTraitScores(
        questions,
        answerByQuestionId
      );

      const { data: prevRevs } = await db
        .from("roommate_reviews")
        .select(
          "reviewer_id, sleep_score, clean_score, noise_score, active_score, temp_score, created_at, updated_at"
        )
        .eq("reviewee_id", uid)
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
        prevRevs ?? []
      );
      const { finalScores, reviewApplied } = calculateFinalTraitScores(
        rawScores,
        latestPrevReviews
      );

      computedFinalScores[spec.key] = finalScores;

      await db.from("survey_responses").upsert(
        resolvedResponses.map((r) => ({
          user_id: uid,
          question_id: r.questionId,
          semester: CURRENT_SEMESTER,
          selected_value: r.selectedValue,
          score: r.score,
        })),
        { onConflict: "user_id,question_id,semester" }
      );

      await db.from("user_weights").upsert(
        {
          user_id: uid,
          ...spec.weights,
        },
        { onConflict: "user_id" }
      );

      await db.from("user_profiles").upsert(
        {
          user_id: uid,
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
          bio: spec.bio,
        },
        { onConflict: "user_id,semester" }
      );
    }

    // student3 → student1 PENDING 매칭 신청 1건 생성
    const s3Spec = DEMO_STUDENTS_SPEC.find((s) => s.key === "student3")!;
    const s3ToS1Score = calculateCompatibility(
      computedFinalScores.student3!,
      computedFinalScores.student1!,
      s3Spec.weights
    ).score;

    await db.from("match_requests").insert({
      semester: CURRENT_SEMESTER,
      sender_id: demoIdByKey.student3!,
      receiver_id: demoIdByKey.student1!,
      compatibility_score: s3ToS1Score,
      status: "PENDING",
      message:
        "안녕하세요 민준님! 생활 패턴과 청결 기준이 잘 맞는 것 같아 룸메이트 매칭 신청드립니다. 확인 부탁드려요!",
    });

    // 피드백 샘플 2건 복구 (존재 시 초기 상태 복구, 미존재 시 삽입)
    for (const fb of DEMO_FEEDBACK_SAMPLES) {
      const uid = demoIdByKey[fb.userKey]!;
      const { data: existingFb } = await db
        .from("user_feedbacks")
        .select("id")
        .eq("user_id", uid)
        .eq("title", fb.title)
        .maybeSingle<{ id: string }>();

      if (existingFb) {
        await db
          .from("user_feedbacks")
          .update({
            category: fb.category,
            content: fb.content,
            status: fb.status,
            admin_reply: fb.admin_reply,
            resolved_by: null,
            resolved_at: null,
          })
          .eq("id", existingFb.id);
      } else {
        await db.from("user_feedbacks").insert({
          user_id: uid,
          category: fb.category,
          title: fb.title,
          content: fb.content,
          status: fb.status,
          admin_reply: fb.admin_reply,
        });
      }
    }

    return NextResponse.json(
      {
        mode: "DEMO_RESEED",
        semester: CURRENT_SEMESTER,
        message: `${CURRENT_SEMESTER}학기 시연용 데모 데이터 복구가 완료되었습니다. (student1~8 설문·가중치·프로필, student2 직전 학기 리뷰 2건, student3→student1 대기 신청 1건, 피드백 2건 복구 완료)`,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { message: "초기화 처리 중 서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
