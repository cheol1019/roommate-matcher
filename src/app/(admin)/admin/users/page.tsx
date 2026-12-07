import type { Metadata } from "next";
import { CURRENT_SEMESTER } from "@/lib/constants/domain";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import {
  AdminUsersClient,
  type AdminStudentAccountView,
} from "@/components/admin/AdminUsersClient";
import type { MatchResultRow, UserRow } from "@/types/database";

export const metadata: Metadata = {
  title: "계정 관리 | 동서대 관리자 콘솔",
};

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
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

  const [{ data: students }, { data: matches }] = await Promise.all([
    db
      .from("users")
      .select(
        "id, name, email, student_id, department, gender, is_smoker, matching_status, email_verified, is_active, created_at"
      )
      .eq("role", "STUDENT")
      .order("created_at", { ascending: false })
      .returns<
        Pick<
          UserRow,
          | "id"
          | "name"
          | "email"
          | "student_id"
          | "department"
          | "gender"
          | "is_smoker"
          | "matching_status"
          | "email_verified"
          | "is_active"
          | "created_at"
        >[]
      >(),
    db
      .from("match_results")
      .select("user_a_id, user_b_id")
      .eq("semester", CURRENT_SEMESTER)
      .returns<Pick<MatchResultRow, "user_a_id" | "user_b_id">[]>(),
  ]);

  const userNameMap = new Map((students ?? []).map((u) => [u.id, u.name]));
  const partnerNameMap = new Map<string, string>();
  (matches ?? []).forEach((m) => {
    const nameA = userNameMap.get(m.user_a_id) ?? "룸메이트";
    const nameB = userNameMap.get(m.user_b_id) ?? "룸메이트";
    partnerNameMap.set(m.user_a_id, nameB);
    partnerNameMap.set(m.user_b_id, nameA);
  });

  const initialUsers: AdminStudentAccountView[] = (students ?? []).map((u) => ({
    id: u.id,
    name: u.name,
    email: u.email,
    studentId: u.student_id,
    department: u.department,
    gender: u.gender,
    isSmoker: u.is_smoker,
    matchingStatus: u.matching_status,
    emailVerified: u.email_verified,
    isActive: u.is_active,
    createdAt: u.created_at,
    matchedPartnerName: partnerNameMap.get(u.id) ?? null,
  }));

  return (
    <AdminUsersClient semester={CURRENT_SEMESTER} initialUsers={initialUsers} />
  );
}
