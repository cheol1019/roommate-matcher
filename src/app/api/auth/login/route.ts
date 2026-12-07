import { NextResponse, type NextRequest } from "next/server";
import { studentLoginSchema } from "@/lib/auth/validators";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import type { MatchingStatus, UserRole } from "@/types/domain";

function getSafeStudentNext(nextValue: unknown): string | null {
  if (typeof nextValue !== "string") return null;
  if (!nextValue.startsWith("/") || nextValue.startsWith("//")) return null;
  if (nextValue.startsWith("/admin")) return null;
  return nextValue;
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

    const body = await request.json().catch(() => null);
    const parsed = studentLoginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          message:
            parsed.error.issues[0]?.message ??
            "이메일과 비밀번호를 확인해 주세요.",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { email, password } = parsed.data;
    const supabase = await createSupabaseServerClient();

    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      if (error?.message.toLowerCase().includes("email not confirmed")) {
        return NextResponse.json(
          {
            code: "EMAIL_NOT_VERIFIED",
            message:
              "동서대학교 웹메일 인증이 완료되지 않았습니다. 메일함의 인증 링크를 클릭하거나 인증 메일을 재발송해 주세요.",
          },
          { status: 403 }
        );
      }

      return NextResponse.json(
        { message: "웹메일 주소 또는 비밀번호가 올바르지 않습니다." },
        { status: 401 }
      );
    }

    const { data: profile } = await supabase
      .from("users")
      .select("role, matching_status, email_verified, is_active")
      .eq("id", data.user.id)
      .maybeSingle<{
        role: UserRole;
        matching_status: MatchingStatus;
        email_verified: boolean;
        is_active: boolean;
      }>();

    if (profile?.role === "ADMIN") {
      await supabase.auth.signOut();
      return NextResponse.json(
        {
          message:
            "관리자 계정은 기숙사 관리자 전용 로그인 페이지(/admin/login)를 이용해 주세요.",
        },
        { status: 403 }
      );
    }

    if (profile && !profile.is_active) {
      await supabase.auth.signOut();
      return NextResponse.json(
        {
          message:
            "비활성화된 계정입니다. 기숙사 행정실 관리자에게 문의해 주세요.",
        },
        { status: 403 }
      );
    }

    const isVerified = profile
      ? profile.email_verified
      : Boolean(data.user.email_confirmed_at);
    if (!isVerified) {
      await supabase.auth.signOut();
      return NextResponse.json(
        {
          code: "EMAIL_NOT_VERIFIED",
          message:
            "동서대학교 웹메일 인증이 완료되지 않았습니다. 메일함에서 인증을 먼저 완료해 주세요.",
        },
        { status: 403 }
      );
    }

    const defaultDest =
      profile?.matching_status === "SURVEY_PENDING" ? "/survey" : "/dashboard";
    const safeNext = getSafeStudentNext(body?.next);

    return NextResponse.json(
      {
        message: "로그인되었습니다.",
        redirectTo: safeNext ?? defaultDest,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { message: "서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요." },
      { status: 500 }
    );
  }
}
