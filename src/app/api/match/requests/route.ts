import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { CURRENT_SEMESTER } from "@/lib/constants/domain";
import { formatStudentYearBadge } from "@/lib/domain/matching";
import {
  calculateCompatibility,
  extractFinalScores,
  isWeightSumValid,
} from "@/lib/domain/scoring";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import type {
  MatchRequestRow,
  UserProfileRow,
  UserRow,
  UserWeightRow,
} from "@/types/database";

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

    const { data: requests, error: reqError } = await supabase
      .from("match_requests")
      .select("*")
      .eq("semester", CURRENT_SEMESTER)
      .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
      .order("created_at", { ascending: false })
      .returns<MatchRequestRow[]>();

    if (reqError) {
      return NextResponse.json(
        { message: "매칭 신청 현황을 조회하는 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    const rows = requests ?? [];
    const counterpartIds = Array.from(
      new Set(
        rows.map((r) => (r.sender_id === user.id ? r.receiver_id : r.sender_id))
      )
    );

    const userMap = new Map<
      string,
      Pick<
        UserRow,
        "id" | "name" | "department" | "student_id" | "gender" | "is_smoker" | "matching_status"
      >
    >();

    if (counterpartIds.length > 0) {
      const { data: counterparts } = await supabase
        .from("users")
        .select(
          "id, name, department, student_id, gender, is_smoker, matching_status"
        )
        .in("id", counterpartIds)
        .returns<
          Pick<
            UserRow,
            | "id"
            | "name"
            | "department"
            | "student_id"
            | "gender"
            | "is_smoker"
            | "matching_status"
          >[]
        >();

      (counterparts ?? []).forEach((u) => userMap.set(u.id, u));
    }

    const formatItem = (row: MatchRequestRow, direction: "SENT" | "RECEIVED") => {
      const counterpartId =
        direction === "SENT" ? row.receiver_id : row.sender_id;
      const counterpart = userMap.get(counterpartId);

      return {
        id: row.id,
        semester: row.semester,
        direction,
        status: row.status,
        compatibilityScore:
          row.compatibility_score !== null
            ? Number(row.compatibility_score)
            : null,
        message: row.message,
        createdAt: row.created_at,
        respondedAt: row.responded_at,
        counterpart: {
          id: counterpartId,
          name: counterpart?.name ?? "알 수 없는 사용자",
          department: counterpart?.department ?? null,
          studentYear: formatStudentYearBadge(counterpart?.student_id ?? null),
          gender: counterpart?.gender ?? null,
          isSmoker: counterpart?.is_smoker ?? false,
          matchingStatus: counterpart?.matching_status ?? "MATCHING_READY",
        },
      };
    };

    const received = rows
      .filter((r) => r.receiver_id === user.id)
      .map((r) => formatItem(r, "RECEIVED"));
    const sent = rows
      .filter((r) => r.sender_id === user.id)
      .map((r) => formatItem(r, "SENT"));

    return NextResponse.json(
      { semester: CURRENT_SEMESTER, received, sent },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { message: "매칭 신청 현황 조회 중 서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}

const createMatchRequestSchema = z.object({
  receiverId: z.string().uuid("올바른 대상 학생 ID가 아닙니다."),
  message: z
    .string()
    .trim()
    .max(200, "신청 메시지는 200자 이내로 입력해 주세요.")
    .optional()
    .default(""),
});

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
    const parsed = createMatchRequestSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        {
          message:
            parsed.error.issues[0]?.message ?? "매칭 신청 요청값이 올바르지 않습니다.",
        },
        { status: 400 }
      );
    }

    const { receiverId, message } = parsed.data;

    if (receiverId === user.id) {
      return NextResponse.json(
        { message: "본인에게는 매칭 신청을 보낼 수 없습니다." },
        { status: 400 }
      );
    }

    const [
      { data: sender },
      { data: receiver },
      { data: senderProfile },
      { data: receiverProfile },
      { data: senderWeights },
    ] = await Promise.all([
      supabase
        .from("users")
        .select(
          "id, role, gender, is_smoker, matching_status, email_verified, is_active"
        )
        .eq("id", user.id)
        .maybeSingle<
          Pick<
            UserRow,
            | "id"
            | "role"
            | "gender"
            | "is_smoker"
            | "matching_status"
            | "email_verified"
            | "is_active"
          >
        >(),
      supabase
        .from("users")
        .select(
          "id, name, role, gender, is_smoker, matching_status, email_verified, is_active"
        )
        .eq("id", receiverId)
        .maybeSingle<
          Pick<
            UserRow,
            | "id"
            | "name"
            | "role"
            | "gender"
            | "is_smoker"
            | "matching_status"
            | "email_verified"
            | "is_active"
          >
        >(),
      supabase
        .from("user_profiles")
        .select("*")
        .eq("user_id", user.id)
        .eq("semester", CURRENT_SEMESTER)
        .maybeSingle<UserProfileRow>(),
      supabase
        .from("user_profiles")
        .select("*")
        .eq("user_id", receiverId)
        .eq("semester", CURRENT_SEMESTER)
        .maybeSingle<UserProfileRow>(),
      supabase
        .from("user_weights")
        .select(
          "sleep_weight, clean_weight, noise_weight, active_weight, temp_weight"
        )
        .eq("user_id", user.id)
        .maybeSingle<
          Pick<
            UserWeightRow,
            | "sleep_weight"
            | "clean_weight"
            | "noise_weight"
            | "active_weight"
            | "temp_weight"
          >
        >(),
    ]);

    if (!sender || sender.role !== "STUDENT" || !sender.is_active) {
      return NextResponse.json(
        { message: "재학생 활성 계정만 매칭 신청을 보낼 수 있습니다." },
        { status: 403 }
      );
    }

    if (sender.matching_status === "MATCHED") {
      return NextResponse.json(
        { message: "이미 이번 학기 매칭이 확정되어 추가 신청이 불가합니다." },
        { status: 400 }
      );
    }

    if (!senderProfile || !senderWeights || !isWeightSumValid(senderWeights)) {
      return NextResponse.json(
        {
          message:
            "설문과 5대 영역 가중치(합계 100%) 설정을 완료한 뒤 매칭을 신청해 주세요.",
        },
        { status: 400 }
      );
    }

    if (
      !receiver ||
      receiver.role !== "STUDENT" ||
      !receiver.is_active ||
      !receiver.email_verified
    ) {
      return NextResponse.json(
        { message: "매칭 신청이 가능한 대상 학생을 찾을 수 없습니다." },
        { status: 404 }
      );
    }

    if (receiver.matching_status === "MATCHED") {
      return NextResponse.json(
        { message: "상대방은 이미 이번 학기 룸메이트 매칭이 확정되었습니다." },
        { status: 409 }
      );
    }

    if (
      sender.gender !== receiver.gender ||
      sender.is_smoker !== receiver.is_smoker
    ) {
      return NextResponse.json(
        {
          message:
            "성별 및 흡연 여부(하드 필터)가 일치하는 학생에게만 매칭 신청을 보낼 수 있습니다.",
        },
        { status: 400 }
      );
    }

    if (!receiverProfile) {
      return NextResponse.json(
        { message: "상대방이 아직 이번 학기 설문을 완료하지 않았습니다." },
        { status: 400 }
      );
    }

    // 중복 PENDING 신청 및 역방향 신청 확인
    const { data: existingRequests } = await supabase
      .from("match_requests")
      .select("id, sender_id, receiver_id, status")
      .eq("semester", CURRENT_SEMESTER)
      .eq("status", "PENDING")
      .or(
        `and(sender_id.eq.${user.id},receiver_id.eq.${receiverId}),and(sender_id.eq.${receiverId},receiver_id.eq.${user.id})`
      )
      .returns<
        Pick<MatchRequestRow, "id" | "sender_id" | "receiver_id" | "status">[]
      >();

    const alreadySent = (existingRequests ?? []).find(
      (r) => r.sender_id === user.id && r.receiver_id === receiverId
    );
    if (alreadySent) {
      return NextResponse.json(
        { message: "이미 해당 학생에게 보낸 매칭 신청이 대기 중입니다." },
        { status: 409 }
      );
    }

    const alreadyReceived = (existingRequests ?? []).find(
      (r) => r.sender_id === receiverId && r.receiver_id === user.id
    );
    if (alreadyReceived) {
      return NextResponse.json(
        {
          message:
            "상대방이 이미 회원님께 매칭을 신청했습니다. 신청 현황 화면에서 바로 수락할 수 있습니다.",
        },
        { status: 409 }
      );
    }

    const compatibility = calculateCompatibility(
      extractFinalScores(senderProfile),
      extractFinalScores(receiverProfile),
      senderWeights
    );

    const { data: inserted, error: insertError } = await supabase
      .from("match_requests")
      .insert({
        semester: CURRENT_SEMESTER,
        sender_id: user.id,
        receiver_id: receiverId,
        compatibility_score: compatibility.score,
        status: "PENDING",
        message: message || null,
      })
      .select("*")
      .single<MatchRequestRow>();

    if (insertError) {
      if (insertError.code === "23505") {
        return NextResponse.json(
          { message: "이미 해당 학생에게 대기 중인 매칭 신청이 존재합니다." },
          { status: 409 }
        );
      }
      return NextResponse.json(
        { message: "매칭 신청 저장 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    if (sender.matching_status === "MATCHING_READY") {
      await supabase
        .from("users")
        .update({ matching_status: "REQUEST_PENDING" })
        .eq("id", user.id);
    }

    return NextResponse.json(
      {
        message: `${receiver.name}님에게 룸메이트 매칭 신청을 보냈습니다.`,
        request: inserted,
      },
      { status: 201 }
    );
  } catch {
    return NextResponse.json(
      { message: "매칭 신청 처리 중 서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
