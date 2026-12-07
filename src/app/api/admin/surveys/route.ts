import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import type { SurveyQuestionRow } from "@/types/database";

const optionSchema = z.object({
  value: z.number().int("선택지 번호는 정수여야 합니다.").min(1),
  label: z.string().trim().min(1, "선택지 라벨을 입력해 주세요.").max(120),
  score: z
    .number()
    .min(0, "배점은 0점 이상이어야 합니다.")
    .max(100, "배점은 100점 이하이어야 합니다."),
});

const createQuestionSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "문항 코드는 2자 이상 입력해 주세요.")
    .max(60)
    .regex(
      /^[A-Z0-9_]+$/,
      "문항 코드는 영문 대문자, 숫자, 밑줄(_)만 사용할 수 있습니다."
    ),
  category: z.enum(["sleep", "clean", "noise", "active", "temp"], {
    errorMap: () => ({ message: "5대 성향 영역을 선택해 주세요." }),
  }),
  sub_metric: z.string().trim().min(2, "세부 지표를 입력해 주세요.").max(60),
  question_text: z
    .string()
    .trim()
    .min(5, "설문 문항은 5자 이상 입력해 주세요.")
    .max(300),
  description: z.string().trim().max(300).optional().default(""),
  display_order: z.number().int().min(0).max(999).default(10),
  is_active: z.boolean().default(true),
  options: z
    .array(optionSchema)
    .min(2, "선택지는 최소 2개 이상 등록해 주세요.")
    .max(10, "선택지는 최대 10개까지 등록할 수 있습니다."),
});

export async function GET() {
  try {
    const auth = await requireAdminApi();
    if (!auth.ok) return auth.response;

    const { data, error } = await auth.db
      .from("survey_questions")
      .select("*")
      .order("display_order", { ascending: true })
      .order("created_at", { ascending: true })
      .returns<SurveyQuestionRow[]>();

    if (error) {
      return NextResponse.json(
        { message: "설문 문항 목록을 불러오는 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    return NextResponse.json({ items: data ?? [] }, { status: 200 });
  } catch {
    return NextResponse.json(
      { message: "설문 문항 조회 중 서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const auth = await requireAdminApi();
    if (!auth.ok) return auth.response;

    const body = await request.json().catch(() => null);
    const parsed = createQuestionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          message:
            parsed.error.issues[0]?.message ?? "문항 입력값을 확인해 주세요.",
        },
        { status: 400 }
      );
    }

    const payload = parsed.data;

    const { data, error } = await auth.db
      .from("survey_questions")
      .insert({
        code: payload.code,
        category: payload.category,
        sub_metric: payload.sub_metric,
        question_text: payload.question_text,
        description: payload.description || null,
        display_order: payload.display_order,
        is_active: payload.is_active,
        options: payload.options,
      })
      .select("*")
      .single<SurveyQuestionRow>();

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json(
          { message: "이미 사용 중인 문항 코드입니다. 다른 코드를 입력해 주세요." },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { message: "설문 문항 추가 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { message: "새 설문 문항이 추가되었습니다.", item: data },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { message: "설문 문항 추가 중 서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
