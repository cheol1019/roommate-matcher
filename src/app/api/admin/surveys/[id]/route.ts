import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import type { SurveyQuestionRow } from "@/types/database";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const optionSchema = z.object({
  value: z.number().int().min(1),
  label: z.string().trim().min(1, "선택지 라벨을 입력해 주세요.").max(120),
  score: z.number().min(0).max(100),
});

const updateQuestionSchema = z.object({
  category: z.enum(["sleep", "clean", "noise", "active", "temp"]).optional(),
  sub_metric: z.string().trim().min(2).max(60).optional(),
  question_text: z.string().trim().min(5).max(300).optional(),
  description: z.string().trim().max(300).nullable().optional(),
  display_order: z.number().int().min(0).max(999).optional(),
  is_active: z.boolean().optional(),
  options: z.array(optionSchema).min(2).max(10).optional(),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireAdminApi();
    if (!auth.ok) return auth.response;

    const { id } = await context.params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json(
        { message: "유효하지 않은 설문 문항 ID입니다." },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = updateQuestionSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          message:
            parsed.error.issues[0]?.message ?? "수정할 문항 정보를 확인해 주세요.",
        },
        { status: 400 }
      );
    }

    const updates = parsed.data;
    if (Object.keys(updates).length === 0) {
      return NextResponse.json(
        { message: "변경할 항목이 없습니다." },
        { status: 400 }
      );
    }

    const { data, error } = await auth.db
      .from("survey_questions")
      .update({
        ...updates,
        ...(updates.description !== undefined
          ? { description: updates.description || null }
          : {}),
      })
      .eq("id", id)
      .select("*")
      .single<SurveyQuestionRow>();

    if (error || !data) {
      return NextResponse.json(
        { message: "설문 문항 수정 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      { message: "설문 문항이 저장되었습니다.", item: data },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { message: "설문 문항 수정 중 서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
