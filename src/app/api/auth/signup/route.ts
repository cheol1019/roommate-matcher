import { NextResponse, type NextRequest } from "next/server";
import { signupSchema } from "@/lib/auth/validators";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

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
    const parsed = signupSchema.safeParse(body);

    if (!parsed.success) {
      const firstError =
        parsed.error.issues[0]?.message ?? "입력값을 다시 확인해 주세요.";
      return NextResponse.json(
        {
          message: firstError,
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { email, password, name, studentId, department, gender, isSmoker } =
      parsed.data;

    // 서비스 롤 키가 설정된 경우 학번 중복을 사전에 검증하여 친절한 한국어 오류 제공
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const adminClient = createSupabaseAdminClient();
      const { data: existingStudent } = await adminClient
        .from("users")
        .select("id")
        .eq("student_id", studentId)
        .maybeSingle();

      if (existingStudent) {
        return NextResponse.json(
          {
            message: "이미 등록된 학번입니다. 본인의 기존 계정을 확인해 주세요.",
            fieldErrors: { studentId: ["이미 등록된 학번입니다."] },
          },
          { status: 409 }
        );
      }
    }

    const supabase = await createSupabaseServerClient();
    const siteUrl =
      process.env.NEXT_PUBLIC_SITE_URL?.replace(/\/$/, "") ||
      request.nextUrl.origin;

    const { data, error } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${siteUrl}/auth/callback`,
        data: {
          name,
          student_id: studentId,
          department,
          gender,
          is_smoker: isSmoker,
          role: "STUDENT",
        },
      },
    });

    if (error) {
      if (
        error.message.toLowerCase().includes("already registered") ||
        error.message.toLowerCase().includes("already exists")
      ) {
        return NextResponse.json(
          {
            message:
              "이미 가입된 동서대학교 웹메일입니다. 로그인하거나 인증 메일을 확인해 주세요.",
          },
          { status: 409 }
        );
      }
      if (error.message.toLowerCase().includes("rate limit")) {
        return NextResponse.json(
          {
            message:
              "인증 메일 발송 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.",
          },
          { status: 429 }
        );
      }
      return NextResponse.json(
        { message: "회원가입 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요." },
        { status: 400 }
      );
    }

    // 이메일 인증이 켜진 Supabase에서 이미 가입된 이메일은 identities가 빈 배열로 반환됨
    if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
      return NextResponse.json(
        {
          message:
            "이미 가입된 동서대학교 웹메일입니다. 로그인하거나 인증 메일을 재발송해 주세요.",
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        message:
          "인증 메일이 발송되었습니다. 동서대학교 웹메일(@dsu.ac.kr)의 인증 링크를 클릭해 가입을 완료해 주세요.",
        email,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { message: "서버 오류가 발생했습니다. 잠시 후 다시 시도해 주세요." },
      { status: 500 }
    );
  }
}
