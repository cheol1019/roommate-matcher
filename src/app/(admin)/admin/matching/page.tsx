import type { Metadata } from "next";
import { CURRENT_SEMESTER } from "@/lib/constants/domain";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import {
  AdminMatchingClient,
  type ConfirmedPairView,
  type UnmatchedStudentView,
} from "@/components/admin/AdminMatchingClient";
import type {
  MatchResultRow,
  UserProfileRow,
  UserRow,
} from "@/types/database";

export const metadata: Metadata = {
  title: "미매칭자 일괄 배정 | 동서대 관리자 콘솔",
};

export const dynamic = "force-dynamic";

export default async function AdminMatchingBatchPage() {
  if (!hasSupabaseEnv()) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        Supabase 환경변수가 설정되지 않았습니다. <code>.env.local</code> 파일을
        확인해 주세요.
      </div>
    );
  }

  const supabase = await createSupabaseServerClient();
  const db = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createSupabaseAdminClient()
    : supabase;

  const [{ data: students }, { data: profiles }, { data: matches }] =
    await Promise.all([
      db
        .from("users")
        .select(
          "id, name, student_id, department, gender, is_smoker, matching_status, email_verified, is_active"
        )
        .eq("role", "STUDENT")
        .eq("is_active", true)
        .order("created_at", { ascending: true })
        .returns<
          Pick<
            UserRow,
            | "id"
            | "name"
            | "student_id"
            | "department"
            | "gender"
            | "is_smoker"
            | "matching_status"
            | "email_verified"
            | "is_active"
          >[]
        >(),
      db
        .from("user_profiles")
        .select("user_id")
        .eq("semester", CURRENT_SEMESTER)
        .returns<Pick<UserProfileRow, "user_id">[]>(),
      db
        .from("match_results")
        .select("*")
        .eq("semester", CURRENT_SEMESTER)
        .order("matched_at", { ascending: false })
        .returns<MatchResultRow[]>(),
    ]);

  const userMap = new Map((students ?? []).map((u) => [u.id, u]));
  const profileSet = new Set((profiles ?? []).map((p) => p.user_id));
  const matchedIds = new Set<string>();
  (matches ?? []).forEach((m) => {
    matchedIds.add(m.user_a_id);
    matchedIds.add(m.user_b_id);
  });

  const allActive = students ?? [];
  const surveyPendingCount = allActive.filter(
    (s) => s.matching_status === "SURVEY_PENDING" && !matchedIds.has(s.id)
  ).length;

  const unmatchedEligible: UnmatchedStudentView[] = allActive
    .filter(
      (s) =>
        s.email_verified &&
        (s.matching_status === "MATCHING_READY" ||
          s.matching_status === "REQUEST_PENDING") &&
        !matchedIds.has(s.id)
    )
    .map((s) => ({
      id: s.id,
      name: s.name,
      studentId: s.student_id,
      department: s.department,
      gender: s.gender,
      isSmoker: s.is_smoker,
      matchingStatus: s.matching_status,
      emailVerified: s.email_verified,
      hasProfile: profileSet.has(s.id),
    }));

  const recentMatches: ConfirmedPairView[] = (matches ?? []).map((m) => {
    const userA = userMap.get(m.user_a_id);
    const userB = userMap.get(m.user_b_id);
    return {
      id: m.id,
      userAName: userA?.name ?? "학생 A",
      userBName: userB?.name ?? "학생 B",
      gender: userA?.gender ?? userB?.gender ?? null,
      isSmoker: userA?.is_smoker ?? userB?.is_smoker ?? false,
      matchType: m.match_type,
      compatibilityScore:
        m.compatibility_score !== null ? Number(m.compatibility_score) : null,
      matchedAt: m.matched_at,
    };
  });

  return (
    <AdminMatchingClient
      semester={CURRENT_SEMESTER}
      unmatchedEligible={unmatchedEligible}
      surveyPendingCount={surveyPendingCount}
      recentMatches={recentMatches}
    />
  );
}
