import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CURRENT_SEMESTER } from "@/lib/constants/domain";
import { formatStudentYearBadge } from "@/lib/domain/matching";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import {
  RequestsClient,
  type MatchRequestItemView,
} from "@/components/requests/RequestsClient";
import type { MatchRequestRow, UserRow } from "@/types/database";
import type { MatchingStatus } from "@/types/domain";

export const metadata: Metadata = {
  title: "매칭 신청 현황 | 동서대 Roommate Matcher",
};

export const dynamic = "force-dynamic";

export default async function MatchRequestsPage() {
  if (!hasSupabaseEnv()) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        Supabase 환경변수가 설정되지 않았습니다. <code>.env.local</code> 파일을
        확인해 주세요.
      </div>
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/requests");
  }

  const [{ data: me }, { data: requests }] = await Promise.all([
    supabase
      .from("users")
      .select("matching_status")
      .eq("id", user.id)
      .maybeSingle<{ matching_status: MatchingStatus }>(),
    supabase
      .from("match_requests")
      .select("*")
      .eq("semester", CURRENT_SEMESTER)
      .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
      .order("created_at", { ascending: false })
      .returns<MatchRequestRow[]>(),
  ]);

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
      | "id"
      | "name"
      | "department"
      | "student_id"
      | "gender"
      | "is_smoker"
      | "matching_status"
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

  const mapItem = (
    row: MatchRequestRow,
    direction: "SENT" | "RECEIVED"
  ): MatchRequestItemView => {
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
    .map((r) => mapItem(r, "RECEIVED"));
  const sent = rows
    .filter((r) => r.sender_id === user.id)
    .map((r) => mapItem(r, "SENT"));

  return (
    <RequestsClient
      semester={CURRENT_SEMESTER}
      myMatchingStatus={me?.matching_status ?? "MATCHING_READY"}
      initialReceived={received}
      initialSent={sent}
    />
  );
}
