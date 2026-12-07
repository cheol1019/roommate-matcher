import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import { FeedbackClient } from "@/components/feedback/FeedbackClient";
import type { UserFeedbackRow } from "@/types/database";

export const metadata: Metadata = {
  title: "오류 제보 및 피드백 | 동서대 Roommate Matcher",
};

export const dynamic = "force-dynamic";

export default async function StudentFeedbackPage() {
  if (!hasSupabaseEnv()) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        Supabase 환경변수가 설정되지 않았습니다. <code>.env.local</code> 파일을
        확인해 주세요.
      </div>
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/feedback");
  }

  const { data } = await supabase
    .from("user_feedbacks")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .returns<UserFeedbackRow[]>();

  return <FeedbackClient initialItems={data ?? []} />;
}
