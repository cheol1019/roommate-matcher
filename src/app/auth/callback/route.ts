import { NextResponse, type NextRequest } from "next/server";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import type { MatchingStatus, UserRole } from "@/types/domain";

function getSafeRelativePath(nextParam: string | null): string | null {
  if (!nextParam) return null;
  if (!nextParam.startsWith("/") || nextParam.startsWith("//")) return null;
  return nextParam;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = getSafeRelativePath(searchParams.get("next"));

  if (!hasSupabaseEnv()) {
    return NextResponse.redirect(`${origin}/login?error=env_missing`);
  }

  if (!code) {
    return NextResponse.redirect(`${origin}/login?error=verification_failed`);
  }

  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase.auth.exchangeCodeForSession(code);

  if (error || !data.user) {
    return NextResponse.redirect(`${origin}/login?error=verification_failed`);
  }

  // public.users의 이메일 인증 상태 동기화
  await supabase
    .from("users")
    .update({ email_verified: true })
    .eq("id", data.user.id);

  const { data: profile } = await supabase
    .from("users")
    .select("role, matching_status")
    .eq("id", data.user.id)
    .maybeSingle<{ role: UserRole; matching_status: MatchingStatus }>();

  if (profile?.role === "ADMIN") {
    return NextResponse.redirect(`${origin}${next ?? "/admin/dashboard"}`);
  }

  const defaultStudentDest =
    profile?.matching_status === "SURVEY_PENDING" ? "/survey" : "/dashboard";

  return NextResponse.redirect(
    `${origin}${next ?? defaultStudentDest}?verified=1`
  );
}
