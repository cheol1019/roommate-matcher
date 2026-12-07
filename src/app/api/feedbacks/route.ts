import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import type { UserFeedbackRow } from "@/types/database";

const createFeedbackSchema = z.object({
  category: z.enum(["BUG", "MATCHING", "UX", "OTHER"], {
    errorMap: () => ({ message: "제보 카테고리를 선택해 주세요." }),
  }),
  title: z
    .string()
    .trim()
    .min(2, "제목은 2자 이상 입력해 주세요.")
    .max(100, "제목은 100자 이하로 입력해 주세요."),
  content: z
    .string()
    .trim()
    .min(10, "상세 내용은 10자 이상 입력해 주세요.")
    .max(2000, "상세 내용은 2,000자 이하로 입력해 주세요."),
});

export async function GET() {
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

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { message: "로그인이 필요한 기능입니다." },
        { status: 401 }
      );
    }

    const { data, error } = await supabase
      .from("user_feedbacks")
      .select("*")
      .eq("user_id", user.id)
      .order("created_at", { ascending: false })
      .returns<UserFeedbackRow[]>();

    if (error) {
      return NextResponse.json(
        { message: "접수된 제보 내역을 불러오는 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    return NextResponse.json({ items: data ?? [] }, { status: 200 });
  } catch {
    return NextResponse.json(
      { message: "제보 내역 조회 중 서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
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

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { message: "로그인이 필요한 기능입니다." },
        { status: 401 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = createFeedbackSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          message:
            parsed.error.issues[0]?.message ?? "입력값을 다시 확인해 주세요.",
          fieldErrors: parsed.error.flatten().fieldErrors,
        },
        { status: 400 }
      );
    }

    const { category, title, content } = parsed.data;

    const { data, error } = await supabase
      .from("user_feedbacks")
      .insert({
        user_id: user.id,
        category,
        title,
        content,
        status: "OPEN",
      })
      .select("*")
      .single<UserFeedbackRow>();

    if (error || !data) {
      return NextResponse.json(
        { message: "제보 접수 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        message:
          "오류·건의 제보가 정상적으로 접수되었습니다. 담당 관리자 확인 후 처리 상태가 업데이트됩니다.",
        item: data,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { message: "제보 접수 중 서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
