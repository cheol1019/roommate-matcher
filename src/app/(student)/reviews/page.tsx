import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { CURRENT_SEMESTER, getPreviousSemester } from "@/lib/constants/domain";
import { formatStudentYearBadge } from "@/lib/domain/matching";
import {
  deduplicateLatestReviewsByReviewer,
  score100ToRating5,
} from "@/lib/domain/scoring";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import {
  ReviewsClient,
  type ReceivedReviewView,
  type ReviewTargetMatchView,
} from "@/components/reviews/ReviewsClient";
import type {
  MatchResultRow,
  RoommateReviewRow,
  UserRow,
} from "@/types/database";

export const metadata: Metadata = {
  title: "룸메이트 리뷰 | 동서대 Roommate Matcher",
};

export const dynamic = "force-dynamic";

interface RoommateReviewsPageProps {
  searchParams: Promise<{ tab?: string }>;
}

export default async function RoommateReviewsPage({
  searchParams,
}: RoommateReviewsPageProps) {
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
    redirect("/login?next=/reviews");
  }

  const { tab } = await searchParams;
  const previousSemester = getPreviousSemester(CURRENT_SEMESTER);

  const [
    { data: matchResults },
    { data: myWrittenReviews },
    { data: myReceivedReviews },
  ] = await Promise.all([
    supabase
      .from("match_results")
      .select("*")
      .or(`user_a_id.eq.${user.id},user_b_id.eq.${user.id}`)
      .order("semester", { ascending: false })
      .order("matched_at", { ascending: false })
      .returns<MatchResultRow[]>(),
    supabase
      .from("roommate_reviews")
      .select("*")
      .eq("reviewer_id", user.id)
      .order("updated_at", { ascending: false })
      .returns<RoommateReviewRow[]>(),
    supabase
      .from("roommate_reviews")
      .select("*")
      .eq("reviewee_id", user.id)
      .order("updated_at", { ascending: false })
      .order("created_at", { ascending: false })
      .returns<RoommateReviewRow[]>(),
  ]);

  const matches = matchResults ?? [];
  const partnerIds = Array.from(
    new Set(
      matches.map((m) => (m.user_a_id === user.id ? m.user_b_id : m.user_a_id))
    )
  );

  const partnerMap = new Map<
    string,
    Pick<UserRow, "id" | "name" | "department" | "student_id">
  >();

  if (partnerIds.length > 0) {
    const { data: partners } = await supabase
      .from("users")
      .select("id, name, department, student_id")
      .in("id", partnerIds)
      .returns<Pick<UserRow, "id" | "name" | "department" | "student_id">[]>();

    (partners ?? []).forEach((p) => partnerMap.set(p.id, p));
  }

  const reviewByMatchId = new Map<string, RoommateReviewRow>();
  (myWrittenReviews ?? []).forEach((rev) => {
    if (!reviewByMatchId.has(rev.match_result_id)) {
      reviewByMatchId.set(rev.match_result_id, rev);
    }
  });

  const targets: ReviewTargetMatchView[] = matches.map((m) => {
    const partnerId = m.user_a_id === user.id ? m.user_b_id : m.user_a_id;
    const partner = partnerMap.get(partnerId);
    const existing = reviewByMatchId.get(m.id);

    return {
      matchResultId: m.id,
      semester: m.semester,
      roomNumber: m.room_number,
      matchedAt: m.matched_at,
      partner: {
        id: partnerId,
        name: partner?.name ?? "알 수 없는 룸메이트",
        department: partner?.department ?? null,
        studentYear: formatStudentYearBadge(partner?.student_id ?? null),
      },
      existingReview: existing
        ? {
            id: existing.id,
            sleepRating: score100ToRating5(Number(existing.sleep_score)),
            cleanRating: score100ToRating5(Number(existing.clean_score)),
            noiseRating: score100ToRating5(Number(existing.noise_score)),
            activeRating: score100ToRating5(Number(existing.active_score)),
            tempRating: score100ToRating5(Number(existing.temp_score)),
            comment: existing.comment ?? "",
            updatedAt: existing.updated_at,
          }
        : null,
    };
  });

  // 동일 작성자가 나에게 중복 작성한 리뷰는 가장 최근 작성본 1건만 표시
  const latestReceived = deduplicateLatestReviewsByReviewer(
    myReceivedReviews ?? []
  );

  const receivedReviews: ReceivedReviewView[] = latestReceived.map((r) => ({
    id: r.id,
    semester: r.semester,
    sleepScore: Number(r.sleep_score),
    cleanScore: Number(r.clean_score),
    noiseScore: Number(r.noise_score),
    activeScore: Number(r.active_score),
    tempScore: Number(r.temp_score),
    comment: r.comment,
    updatedAt: r.updated_at || r.created_at,
  }));

  const initialTab =
    tab === "received" || (targets.length === 0 && receivedReviews.length > 0)
      ? "RECEIVED"
      : "WRITE";

  return (
    <ReviewsClient
      currentSemester={CURRENT_SEMESTER}
      previousSemester={previousSemester}
      initialTab={initialTab}
      targets={targets}
      receivedReviews={receivedReviews}
    />
  );
}
