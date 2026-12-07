import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import type { MatchRequestRow, MatchResultRow, UserRow } from "@/types/database";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const actionSchema = z.object({
  action: z.enum(["ACCEPT", "REJECT", "CANCEL"], {
    errorMap: () => ({
      message: "유효한 처리 요청(수락/거절/취소)이 아닙니다.",
    }),
  }),
});

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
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

    const { id } = await context.params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json(
        { message: "유효하지 않은 매칭 신청 ID입니다." },
        { status: 400 }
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
    const parsed = actionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        {
          message:
            parsed.error.issues[0]?.message ?? "요청 형식이 올바르지 않습니다.",
        },
        { status: 400 }
      );
    }

    const { action } = parsed.data;
    const db = process.env.SUPABASE_SERVICE_ROLE_KEY
      ? createSupabaseAdminClient()
      : supabase;

    // 1. 신청 레코드 조회 및 당사자 검증
    const { data: reqRow, error: fetchError } = await db
      .from("match_requests")
      .select("*")
      .eq("id", id)
      .maybeSingle<MatchRequestRow>();

    if (fetchError || !reqRow) {
      return NextResponse.json(
        { message: "해당 매칭 신청 내역을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    if (reqRow.sender_id !== user.id && reqRow.receiver_id !== user.id) {
      return NextResponse.json(
        { message: "해당 매칭 신청을 처리할 권한이 없습니다." },
        { status: 403 }
      );
    }

    if (reqRow.status !== "PENDING") {
      return NextResponse.json(
        { message: "이미 처리되었거나 취소된 매칭 신청입니다." },
        { status: 409 }
      );
    }

    const nowIso = new Date().toISOString();

    // Helper: 송신자에게 남은 PENDING 보낸 신청이 없으면 REQUEST_PENDING → MATCHING_READY 복귀
    const syncSenderStatusIfIdle = async (senderIds: string[]) => {
      const uniqueIds = Array.from(new Set(senderIds));
      for (const sid of uniqueIds) {
        const [{ data: senderUser }, { count: remainingCount }] =
          await Promise.all([
            db
              .from("users")
              .select("matching_status")
              .eq("id", sid)
              .maybeSingle<Pick<UserRow, "matching_status">>(),
            db
              .from("match_requests")
              .select("id", { count: "exact", head: true })
              .eq("semester", reqRow.semester)
              .eq("sender_id", sid)
              .eq("status", "PENDING"),
          ]);

        if (
          senderUser?.matching_status === "REQUEST_PENDING" &&
          (remainingCount ?? 0) === 0
        ) {
          await db
            .from("users")
            .update({ matching_status: "MATCHING_READY" })
            .eq("id", sid);
        }
      }
    };

    // 2. 보낸 신청 취소 (CANCEL)
    if (action === "CANCEL") {
      if (reqRow.sender_id !== user.id) {
        return NextResponse.json(
          { message: "본인이 보낸 매칭 신청만 취소할 수 있습니다." },
          { status: 403 }
        );
      }

      const { error: cancelError } = await db
        .from("match_requests")
        .update({ status: "CANCELED", responded_at: nowIso })
        .eq("id", reqRow.id)
        .eq("status", "PENDING");

      if (cancelError) {
        return NextResponse.json(
          { message: "매칭 신청 취소 처리 중 오류가 발생했습니다." },
          { status: 500 }
        );
      }

      await syncSenderStatusIfIdle([reqRow.sender_id]);

      return NextResponse.json(
        { message: "보낸 매칭 신청을 취소했습니다.", status: "CANCELED" },
        { status: 200 }
      );
    }

    // 3. 받은 신청 거절 (REJECT)
    if (action === "REJECT") {
      if (reqRow.receiver_id !== user.id) {
        return NextResponse.json(
          { message: "받은 매칭 신청은 수신자 본인만 거절할 수 있습니다." },
          { status: 403 }
        );
      }

      const { error: rejectError } = await db
        .from("match_requests")
        .update({ status: "REJECTED", responded_at: nowIso })
        .eq("id", reqRow.id)
        .eq("status", "PENDING");

      if (rejectError) {
        return NextResponse.json(
          { message: "매칭 신청 거절 처리 중 오류가 발생했습니다." },
          { status: 500 }
        );
      }

      await syncSenderStatusIfIdle([reqRow.sender_id]);

      return NextResponse.json(
        { message: "받은 매칭 신청을 거절했습니다.", status: "REJECTED" },
        { status: 200 }
      );
    }

    // 4. 받은 신청 수락 (ACCEPT) → match_results 확정 (1학기 1인당 1건) + 나머지 대기 신청 자동 취소 + 두 사람 MATCHED 전환
    if (reqRow.receiver_id !== user.id) {
      return NextResponse.json(
        { message: "매칭 요청 수락은 상대방 학생(수신자) 본인만 가능합니다." },
        { status: 403 }
      );
    }

    const [userA, userB] =
      reqRow.sender_id < reqRow.receiver_id
        ? [reqRow.sender_id, reqRow.receiver_id]
        : [reqRow.receiver_id, reqRow.sender_id];

    // 두 사람 중 이미 이번 학기에 확정된 매칭이 있는지 검증
    const [{ data: existingMatches }, { data: pairUsers }] = await Promise.all([
      db
        .from("match_results")
        .select("id")
        .eq("semester", reqRow.semester)
        .or(
          `user_a_id.eq.${userA},user_b_id.eq.${userA},user_a_id.eq.${userB},user_b_id.eq.${userB}`
        )
        .returns<Pick<MatchResultRow, "id">[]>(),
      db
        .from("users")
        .select("id, name, matching_status, gender, is_smoker")
        .in("id", [userA, userB])
        .returns<
          Pick<
            UserRow,
            "id" | "name" | "matching_status" | "gender" | "is_smoker"
          >[]
        >(),
    ]);

    if (
      (existingMatches && existingMatches.length > 0) ||
      (pairUsers ?? []).some((u) => u.matching_status === "MATCHED")
    ) {
      return NextResponse.json(
        {
          message:
            "한 학기에 1인당 1건의 확정 매칭만 허용됩니다. 본인 또는 상대방이 이미 매칭 확정 상태입니다.",
        },
        { status: 409 }
      );
    }

    if (pairUsers && pairUsers.length === 2) {
      const [u1, u2] = pairUsers;
      if (u1.gender !== u2.gender || u1.is_smoker !== u2.is_smoker) {
        return NextResponse.json(
          {
            message:
              "성별 또는 흡연 여부(하드 필터)가 변경되어 매칭을 확정할 수 없습니다.",
          },
          { status: 400 }
        );
      }
    }

    // 4-1. match_results 최종 확정 생성 (DB 트리거로도 1인 1건 이중 보장)
    const { data: matchResult, error: matchInsertError } = await db
      .from("match_results")
      .insert({
        semester: reqRow.semester,
        user_a_id: userA,
        user_b_id: userB,
        match_type: "STUDENT_REQUEST",
        compatibility_score: reqRow.compatibility_score,
        matched_at: nowIso,
      })
      .select("*")
      .single<MatchResultRow>();

    if (matchInsertError || !matchResult) {
      const isDuplicate =
        matchInsertError?.message?.includes("1인당 1건") ||
        matchInsertError?.code === "23505";
      return NextResponse.json(
        {
          message: isDuplicate
            ? "한 학기에 1인당 1건의 확정 매칭만 허용됩니다. 이미 확정된 매칭이 존재합니다."
            : "매칭 최종 확정 처리 중 오류가 발생했습니다.",
        },
        { status: isDuplicate ? 409 : 500 }
      );
    }

    // 4-2. 현재 신청 ACCEPTED 처리
    await db
      .from("match_requests")
      .update({ status: "ACCEPTED", responded_at: nowIso })
      .eq("id", reqRow.id);

    // 4-3. 본인과 상대방의 나머지 모든 PENDING 대기 신청 조회 후 자동 취소(CANCELED)
    const { data: otherPending } = await db
      .from("match_requests")
      .select("id, sender_id")
      .eq("semester", reqRow.semester)
      .eq("status", "PENDING")
      .neq("id", reqRow.id)
      .or(
        `sender_id.eq.${userA},receiver_id.eq.${userA},sender_id.eq.${userB},receiver_id.eq.${userB}`
      )
      .returns<Pick<MatchRequestRow, "id" | "sender_id">[]>();

    const otherPendingIds = (otherPending ?? []).map((r) => r.id);
    const affectedThirdPartySenders = (otherPending ?? [])
      .map((r) => r.sender_id)
      .filter((sid) => sid !== userA && sid !== userB);

    if (otherPendingIds.length > 0) {
      await db
        .from("match_requests")
        .update({ status: "CANCELED", responded_at: nowIso })
        .in("id", otherPendingIds);
    }

    // 4-4. 두 사람의 matching_status를 MATCHED로 전환
    await db
      .from("users")
      .update({ matching_status: "MATCHED" })
      .in("id", [userA, userB]);

    // 4-5. 자동 취소된 제3자 송신자들의 상태도 정리
    if (affectedThirdPartySenders.length > 0) {
      await syncSenderStatusIfIdle(affectedThirdPartySenders);
    }

    return NextResponse.json(
      {
        message:
          "매칭 신청을 수락했습니다! 이번 학기 룸메이트가 최종 확정되었으며, 나머지 대기 신청은 자동 취소되었습니다.",
        matchResult,
        canceledCount: otherPendingIds.length,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { message: "매칭 신청 처리 중 서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
