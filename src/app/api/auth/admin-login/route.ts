import crypto from "crypto";
import { NextResponse, type NextRequest } from "next/server";
import { adminLoginSchema } from "@/lib/auth/validators";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import type { UserRole } from "@/types/domain";

function timingSafeCompareCode(inputCode: string, expectedCode: string): boolean {
  const inputHash = crypto.createHash("sha256").update(inputCode).digest();
  const expectedHash = crypto.createHash("sha256").update(expectedCode).digest();
  return crypto.timingSafeEqual(inputHash, expectedHash);
}

function getSafeAdminNext(nextValue: unknown): string | null {
  if (typeof nextValue !== "string") return null;
  if (!nextValue.startsWith("/admin") || nextValue === "/admin/login") {
    return null;
  }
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

    const expectedAdminCode = process.env.ADMIN_ACCESS_CODE;
    if (!expectedAdminCode) {
      return NextResponse.json(
        {
          message:
            "서버에 관리자 전용 접속 코드(ADMIN_ACCESS_CODE)가 설정되지 않았습니다.",
        },
        { status: 500 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = adminLoginSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          message:
            parsed.error.issues[0]?.message ??
            "관리자 계정 정보와 인증 코드를 확인해 주세요.",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { email, password, adminCode } = parsed.data;

    if (!timingSafeCompareCode(adminCode, expectedAdminCode)) {
      return NextResponse.json(
        { message: "관리자 전용 인증 코드가 올바르지 않습니다." },
        { status: 401 }
      );
    }

    const supabase = await createSupabaseServerClient();
    const { data, error } = await supabase.auth.signInWithPassword({
      email,
      password,
    });

    if (error || !data.user) {
      return NextResponse.json(
        { message: "관리자 이메일 또는 비밀번호가 올바르지 않습니다." },
        { status: 401 }
      );
    }

    const { data: profile } = await supabase
      .from("users")
      .select("role, is_active")
      .eq("id", data.user.id)
      .maybeSingle<{ role: UserRole; is_active: boolean }>();

    if (!profile || profile.role !== "ADMIN") {
      await supabase.auth.signOut();
      return NextResponse.json(
        { message: "기숙사 관리자 권한이 부여되지 않은 계정입니다." },
        { status: 403 }
      );
    }

    if (!profile.is_active) {
      await supabase.auth.signOut();
      return NextResponse.json(
        { message: "비활성화된 관리자 계정입니다." },
        { status: 403 }
      );
    }

    const safeNext = getSafeAdminNext(body?.next);

    return NextResponse.json(
      {
        message: "관리자 인증이 완료되었습니다.",
        redirectTo: safeNext ?? "/admin/dashboard",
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
