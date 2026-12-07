import { NextResponse, type NextRequest } from "next/server";
import { resendVerificationSchema } from "@/lib/auth/validators";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";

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
    const parsed = resendVerificationSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          message:
            parsed.error.issues[0]?.message ??
            "올바른 동서대학교 웹메일(@dsu.ac.kr)을 입력해 주세요.",
        },
        { status: 400 }
      );
    }

    const supabase = await createSupabaseServerClient();
    const siteUrl =
      process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
      request.nextUrl.origin;

    const { error } = await supabase.auth.resend({
      type: "signup",
      email: parsed.data.email,
      options: {
        emailRedirectTo: `${siteUrl}/auth/callback`,
      },
    });

    if (error) {
      if (error.message.toLowerCase().includes("rate limit")) {
        return NextResponse.json(
          {
            message:
              "인증 메일 재발송 요청이 너무 많습니다. 1분 후 다시 시도해 주세요.",
          },
          { status: 429 }
        );
      }
      return NextResponse.json(
        {
          message:
            "인증 메일 재발송에 실패했습니다. 가입하신 이메일 주소인지 확인해 주세요.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json(
      {
        message:
          "인증 메일을 다시 발송했습니다. 동서대학교 웹메일 받은편지함과 스팸함을 확인해 주세요.",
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
