import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import type { UserFeedbackRow } from "@/types/database";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const updateFeedbackSchema = z.object({
  status: z.enum(["OPEN", "IN_PROGRESS", "RESOLVED"], {
    errorMap: () => ({ message: "유효한 처리 상태를 선택해 주세요." }),
  }),
  admin_reply: z
    .string()
    .trim()
    .max(2000, "관리자 답변은 2,000자 이하로 입력해 주세요.")
    .optional()
    .default(""),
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
        { message: "유효하지 않은 피드백 ID입니다." },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = updateFeedbackSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          message:
            parsed.error.issues[0]?.message ?? "피드백 처리 입력값을 확인해 주세요.",
        },
        { status: 400 }
      );
    }

    const { status, admin_reply } = parsed.data;
    const isResolved = status === "RESOLVED";

    const { data, error } = await auth.db
      .from("user_feedbacks")
      .update({
        status,
        admin_reply: admin_reply || null,
        resolved_by: isResolved ? auth.adminUser.id : null,
        resolved_at: isResolved ? new Date().toISOString() : null,
      })
      .eq("id", id)
      .select("*")
      .single<UserFeedbackRow>();

    if (error || !data) {
      return NextResponse.json(
        { message: "피드백 처리 상태 및 답변 저장 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        message: "피드백 처리 상태와 관리자 답변이 저장되었습니다.",
        item: data,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { message: "피드백 업데이트 중 서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
