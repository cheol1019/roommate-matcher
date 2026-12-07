import type { Metadata } from "next";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import {
  AdminFeedbacksClient,
  type AdminFeedbackItemView,
} from "@/components/admin/AdminFeedbacksClient";
import type { UserFeedbackRow, UserRow } from "@/types/database";

export const metadata: Metadata = {
  title: "피드백 상세 관리 | 동서대 관리자 콘솔",
};

export const dynamic = "force-dynamic";

export default async function AdminFeedbacksPage() {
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

  const { data: feedbackRows } = await db
    .from("user_feedbacks")
    .select("*")
    .order("created_at", { ascending: false })
    .returns<UserFeedbackRow[]>();

  const rows = feedbackRows ?? [];
  const submitterIds = Array.from(
    new Set(rows.map((r) => r.user_id).filter((id): id is string => Boolean(id)))
  );

  const userMap = new Map<
    string,
    Pick<UserRow, "id" | "name" | "email" | "student_id" | "department">
  >();

  if (submitterIds.length > 0) {
    const { data: users } = await db
      .from("users")
      .select("id, name, email, student_id, department")
      .in("id", submitterIds)
      .returns<
        Pick<UserRow, "id" | "name" | "email" | "student_id" | "department">[]
      >();
    (users ?? []).forEach((u) => userMap.set(u.id, u));
  }

  const items: AdminFeedbackItemView[] = rows.map((row) => {
    const u = row.user_id ? userMap.get(row.user_id) : undefined;
    return {
      id: row.id,
      category: row.category,
      title: row.title,
      content: row.content,
      status: row.status,
      admin_reply: row.admin_reply,
      created_at: row.created_at,
      resolved_at: row.resolved_at,
      submitter: u
        ? {
            name: u.name,
            email: u.email,
            studentId: u.student_id,
            department: u.department,
          }
        : null,
    };
  });

  return <AdminFeedbacksClient initialItems={items} />;
}
