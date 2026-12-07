import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import { CURRENT_SEMESTER } from "@/lib/constants/domain";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import type {
  MatchResultRow,
  UserProfileRow,
  UserRow,
} from "@/types/database";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const userActionSchema = z.object({
  action: z.enum(["RESET_VERIFICATION", "UNMATCH", "TOGGLE_ACTIVE"], {
    errorMap: () => ({ message: "유효한 계정 관리 작업이 아닙니다." }),
  }),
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
        { message: "유효하지 않은 사용자 ID입니다." },
        { status: 400 }
      );
    }

    const body = await request.json().catch(() => null);
    const parsed = userActionSchema.safeParse(body);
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
    const { db, adminUser, hasServiceRole } = auth;

    const { data: targetUser, error: fetchError } = await db
      .from("users")
      .select(
        "id, name, email, role, matching_status, email_verified, is_active"
      )
      .eq("id", id)
      .maybeSingle<
        Pick<
          UserRow,
          | "id"
          | "name"
          | "email"
          | "role"
          | "matching_status"
          | "email_verified"
          | "is_active"
        >
      >();

    if (fetchError || !targetUser) {
      return NextResponse.json(
        { message: "대상 계정을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    // 1. 재학생 웹메일 인증 초기화
    if (action === "RESET_VERIFICATION") {
      const { error: updateErr } = await db
        .from("users")
        .update({ email_verified: false })
        .eq("id", id);

      if (updateErr) {
        return NextResponse.json(
          { message: "재학생 인증 초기화 중 오류가 발생했습니다." },
          { status: 500 }
        );
      }

      if (hasServiceRole) {
        try {
          const adminAuthClient = createSupabaseAdminClient();
          await adminAuthClient.auth.admin.updateUserById(id, {
            email_confirm: false,
          });
        } catch {
          // public.users.email_verified = false가 미들웨어 및 로그인에서 우선 검증됩니다.
        }
      }

      return NextResponse.json(
        {
          message: `${targetUser.name}님의 웹메일 인증 상태가 초기화되었습니다. 재로그인 시 이메일 재인증이 필요합니다.`,
        },
        { status: 200 }
      );
    }

    // 2. 매칭 강제 해제 (match_results 삭제 + 두 사람 상태 복구)
    if (action === "UNMATCH") {
      const { data: matchRows, error: matchFetchErr } = await db
        .from("match_results")
        .select("*")
        .eq("semester", CURRENT_SEMESTER)
        .or(`user_a_id.eq.${id},user_b_id.eq.${id}`)
        .returns<MatchResultRow[]>();

      if (matchFetchErr) {
        return NextResponse.json(
          { message: "확정 매칭 조회 중 오류가 발생했습니다." },
          { status: 500 }
        );
      }

      const affectedUserIds = new Set<string>([id]);
      const matchIds: string[] = [];

      (matchRows ?? []).forEach((row) => {
        matchIds.push(row.id);
        affectedUserIds.add(row.user_a_id);
        affectedUserIds.add(row.user_b_id);
      });

      if (matchIds.length > 0) {
        const { error: deleteErr } = await db
          .from("match_results")
          .delete()
          .in("id", matchIds);

        if (deleteErr) {
          return NextResponse.json(
            { message: "확정 매칭 삭제 중 오류가 발생했습니다." },
            { status: 500 }
          );
        }
      }

      const affectedList = Array.from(affectedUserIds);

      // 기존 ACCEPTED 요청이 있다면 CANCELED로 정리
      await db
        .from("match_requests")
        .update({ status: "CANCELED", responded_at: new Date().toISOString() })
        .eq("semester", CURRENT_SEMESTER)
        .eq("status", "ACCEPTED")
        .or(
          `sender_id.in.(${affectedList.join(",")}),receiver_id.in.(${affectedList.join(",")})`
        );

      // 각 사용자의 이번 학기 설문 완료 여부에 따라 MATCHING_READY 또는 SURVEY_PENDING 복구
      const { data: profiles } = await db
        .from("user_profiles")
        .select("user_id")
        .eq("semester", CURRENT_SEMESTER)
        .in("user_id", affectedList)
        .returns<Pick<UserProfileRow, "user_id">[]>();

      const hasProfileSet = new Set((profiles ?? []).map((p) => p.user_id));

      for (const uid of affectedList) {
        const restoredStatus = hasProfileSet.has(uid)
          ? "MATCHING_READY"
          : "SURVEY_PENDING";
        await db
          .from("users")
          .update({ matching_status: restoredStatus })
          .eq("id", uid);
      }

      return NextResponse.json(
        {
          message:
            matchIds.length > 0
              ? `${targetUser.name}님과 기존 룸메이트의 ${CURRENT_SEMESTER}학기 매칭이 강제 해제되고 상태가 복구되었습니다.`
              : `${targetUser.name}님의 매칭 상태가 대기 상태로 복구되었습니다.`,
        },
        { status: 200 }
      );
    }

    // 3. 계정 활성화 / 정지 토글
    if (id === adminUser.id) {
      return NextResponse.json(
        { message: "현재 로그인된 본인 관리자 계정은 정지할 수 없습니다." },
        { status: 400 }
      );
    }

    const nextActive = !targetUser.is_active;
    const { error: activeErr } = await db
      .from("users")
      .update({ is_active: nextActive })
      .eq("id", id);

    if (activeErr) {
      return NextResponse.json(
        { message: "계정 활성 상태 변경 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    return NextResponse.json(
      {
        message: `${targetUser.name}님의 계정이 ${nextActive ? "활성화" : "정지(비활성화)"}되었습니다.`,
        is_active: nextActive,
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { message: "계정 관리 작업 중 서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
