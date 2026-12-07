import type { Metadata } from "next";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import { AdminSurveysClient } from "@/components/admin/AdminSurveysClient";
import type { SurveyQuestionRow } from "@/types/database";

export const metadata: Metadata = {
  title: "설문 문항 관리 | 동서대 관리자 콘솔",
};

export const dynamic = "force-dynamic";

export default async function AdminSurveysPage() {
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

  const { data } = await db
    .from("survey_questions")
    .select("*")
    .order("display_order", { ascending: true })
    .order("created_at", { ascending: true })
    .returns<SurveyQuestionRow[]>();

  return <AdminSurveysClient initialQuestions={data ?? []} />;
}
