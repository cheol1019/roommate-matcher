import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  MessageSquareQuote,
  ShieldCheck,
  Sparkles,
  Star,
} from "lucide-react";
import {
  CURRENT_SEMESTER,
  GENDER_LABELS,
  TRAIT_METADATA,
  TRAIT_ORDER,
  getPreviousSemester,
} from "@/lib/constants/domain";
import {
  formatStudentYearBadge,
  type PairRequestState,
} from "@/lib/domain/matching";
import {
  calculateCompatibility,
  deduplicateLatestReviewsByReviewer,
  extractFinalScores,
  score100ToRating5,
} from "@/lib/domain/scoring";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import { CompareRadarChart } from "@/components/compare/CompareRadarChart";
import { MatchRequestButton } from "@/components/match/MatchRequestButton";
import type {
  MatchRequestRow,
  MatchResultRow,
  RoommateReviewRow,
  UserProfileRow,
  UserRow,
  UserWeightRow,
} from "@/types/database";
import type { TraitScores } from "@/types/domain";

export const metadata: Metadata = {
  title: "성향 상세 비교 및 리뷰 | 동서대 Roommate Matcher",
};

export const dynamic = "force-dynamic";

interface ComparePageProps {
  params: Promise<{ targetId: string }>;
}

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export default async function CompareTargetPage({ params }: ComparePageProps) {
  const { targetId } = await params;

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
    redirect(`/login?next=/compare/${encodeURIComponent(targetId)}`);
  }

  if (!UUID_REGEX.test(targetId) || targetId === user.id) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <h1 className="text-lg font-bold text-slate-900">
          비교할 수 없는 대상입니다
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          유효한 다른 재학생의 프로필을 선택해 주세요.
        </p>
        <Link
          href="/dashboard"
          className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
        >
          <ArrowLeft className="h-4 w-4" />
          대시보드로 돌아가기
        </Link>
      </div>
    );
  }

  const previousSemester = getPreviousSemester(CURRENT_SEMESTER);

  const [
    { data: me },
    { data: myProfile },
    { data: myWeights },
    { data: target },
    { data: targetProfile },
    { data: prevReviews },
    { data: pairRequests },
    { data: myMatchResult },
  ] = await Promise.all([
    supabase
      .from("users")
      .select("id, name, gender, is_smoker, matching_status")
      .eq("id", user.id)
      .maybeSingle<
        Pick<
          UserRow,
          "id" | "name" | "gender" | "is_smoker" | "matching_status"
        >
      >(),
    supabase
      .from("user_profiles")
      .select("*")
      .eq("user_id", user.id)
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
    supabase
      .from("users")
      .select(
        "id, name, department, student_id, gender, is_smoker, matching_status, email_verified, is_active, role"
      )
      .eq("id", targetId)
      .maybeSingle<
        Pick<
          UserRow,
          | "id"
          | "name"
          | "department"
          | "student_id"
          | "gender"
          | "is_smoker"
          | "matching_status"
          | "email_verified"
          | "is_active"
          | "role"
        >
      >(),
    supabase
      .from("user_profiles")
      .select("*")
      .eq("user_id", targetId)
      .eq("semester", CURRENT_SEMESTER)
      .maybeSingle<UserProfileRow>(),
    supabase
      .from("roommate_reviews")
      .select("*")
      .eq("reviewee_id", targetId)
      .eq("semester", previousSemester)
      .order("updated_at", { ascending: false })
      .order("created_at", { ascending: false })
      .returns<RoommateReviewRow[]>(),
    supabase
      .from("match_requests")
      .select("id, sender_id, receiver_id, status")
      .eq("semester", CURRENT_SEMESTER)
      .eq("status", "PENDING")
      .or(
        `and(sender_id.eq.${user.id},receiver_id.eq.${targetId}),and(sender_id.eq.${targetId},receiver_id.eq.${user.id})`
      )
      .returns<
        Pick<MatchRequestRow, "id" | "sender_id" | "receiver_id" | "status">[]
      >(),
    supabase
      .from("match_results")
      .select("user_a_id, user_b_id")
      .eq("semester", CURRENT_SEMESTER)
      .or(`user_a_id.eq.${user.id},user_b_id.eq.${user.id}`)
      .maybeSingle<Pick<MatchResultRow, "user_a_id" | "user_b_id">>(),
  ]);

  if (!me || !myProfile || !myWeights) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <h1 className="text-lg font-bold text-slate-900">
          설문 및 가중치 설정이 먼저 필요합니다
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          본인의 생활 습관 설문과 5대 영역 가중치(100%)를 완료해야 상세 비교를
          볼 수 있습니다.
        </p>
        <Link
          href="/survey"
          className="mt-5 inline-flex items-center rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
        >
          설문 및 가중치 설정하러 가기
        </Link>
      </div>
    );
  }

  if (
    !target ||
    target.role !== "STUDENT" ||
    !target.is_active ||
    !targetProfile
  ) {
    return (
      <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
        <h1 className="text-lg font-bold text-slate-900">
          해당 학생의 {CURRENT_SEMESTER}학기 성향 프로필을 찾을 수 없습니다
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          아직 이번 학기 설문을 완료하지 않았거나 비활성화된 계정입니다.
        </p>
        <Link
          href="/dashboard"
          className="mt-5 inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
        >
          <ArrowLeft className="h-4 w-4" />
          대시보드로 돌아가기
        </Link>
      </div>
    );
  }

  const myScores = extractFinalScores(myProfile);
  const targetScores = extractFinalScores(targetProfile);
  const compatibility = calculateCompatibility(
    myScores,
    targetScores,
    myWeights
  );

  const hardFilterMatched =
    me.gender === target.gender && me.is_smoker === target.is_smoker;

  const isMyConfirmedPartner = Boolean(
    myMatchResult &&
      (myMatchResult.user_a_id === target.id ||
        myMatchResult.user_b_id === target.id)
  );

  let pairRequestState: PairRequestState = "NONE";
  for (const req of pairRequests ?? []) {
    if (req.sender_id === user.id && req.receiver_id === target.id) {
      pairRequestState = "SENT_PENDING";
      break;
    }
    if (req.sender_id === target.id && req.receiver_id === user.id) {
      pairRequestState = "RECEIVED_PENDING";
      break;
    }
  }

  let requestDisabled = false;
  let disabledReason: string | undefined;

  if (isMyConfirmedPartner) {
    requestDisabled = true;
    disabledReason = "이미 이번 학기 확정된 룸메이트입니다.";
  } else if (me.matching_status === "MATCHED" || myMatchResult) {
    requestDisabled = true;
    disabledReason = "이미 이번 학기 매칭이 확정되어 추가 신청할 수 없습니다.";
  } else if (target.matching_status === "MATCHED") {
    requestDisabled = true;
    disabledReason = "상대방은 이미 이번 학기 룸메이트 매칭이 확정되었습니다.";
  } else if (!hardFilterMatched) {
    requestDisabled = true;
    disabledReason =
      "성별 또는 흡연 여부(하드 필터)가 일치하지 않아 매칭을 신청할 수 없습니다.";
  } else if (!target.email_verified) {
    requestDisabled = true;
    disabledReason = "상대방의 웹메일 인증이 완료되지 않았습니다.";
  }

  // 직전 학기 정량 리뷰 (동일 작성자 중복 시 가장 최근 작성본 1건만 유지)
  const reviews = deduplicateLatestReviewsByReviewer(prevReviews ?? []);
  const reviewAverages: TraitScores | null =
    reviews.length > 0
      ? {
          sleep:
            Math.round(
              (reviews.reduce((acc, r) => acc + Number(r.sleep_score), 0) /
                reviews.length) *
                10
            ) / 10,
          clean:
            Math.round(
              (reviews.reduce((acc, r) => acc + Number(r.clean_score), 0) /
                reviews.length) *
                10
            ) / 10,
          noise:
            Math.round(
              (reviews.reduce((acc, r) => acc + Number(r.noise_score), 0) /
                reviews.length) *
                10
            ) / 10,
          active:
            Math.round(
              (reviews.reduce((acc, r) => acc + Number(r.active_score), 0) /
                reviews.length) *
                10
            ) / 10,
          temp:
            Math.round(
              (reviews.reduce((acc, r) => acc + Number(r.temp_score), 0) /
                reviews.length) *
                10
            ) / 10,
        }
      : null;

  const yearBadge = formatStudentYearBadge(target.student_id);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-slate-600 transition hover:text-slate-900"
        >
          <ArrowLeft className="h-4 w-4" />
          대시보드로 돌아가기
        </Link>
      </div>

      {/* 상단 요약 카드 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              {isMyConfirmedPartner ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  나의 확정 룸메이트
                </span>
              ) : hardFilterMatched ? (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-emerald-200">
                  <ShieldCheck className="h-3.5 w-3.5" />
                  하드 필터 일치
                </span>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800 ring-1 ring-amber-200">
                  <AlertTriangle className="h-3.5 w-3.5" />
                  하드 필터 불일치
                </span>
              )}

              <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
                {target.gender ? GENDER_LABELS[target.gender] : "미설정"} ·{" "}
                {target.is_smoker ? "흡연" : "비흡연"}
              </span>

              {targetProfile.review_applied && (
                <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700 ring-1 ring-indigo-200">
                  {previousSemester}학기 리뷰 30% 보정 반영
                </span>
              )}
            </div>

            <h1 className="text-2xl font-bold text-slate-900">
              {target.name}님과의 성향 상세 비교
            </h1>
            <p className="text-sm text-slate-600">
              {[target.department, yearBadge]
                .filter(Boolean)
                .join(" · ") || "동서대학교 재학생"}
            </p>
            {targetProfile.bio && (
              <p className="max-w-2xl rounded-xl bg-slate-50 px-4 py-2.5 text-xs leading-relaxed text-slate-700">
                “{targetProfile.bio}”
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-col items-start rounded-2xl border border-rose-200 bg-rose-50/70 px-6 py-4 sm:items-end">
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-rose-700">
              <Sparkles className="h-3.5 w-3.5" />내 가중치 기준 적합도
            </span>
            <div className="mt-1 flex items-baseline gap-1">
              <span className="text-4xl font-extrabold tracking-tight text-rose-600">
                {compatibility.score.toFixed(1)}
              </span>
              <span className="text-sm font-bold text-rose-500">/ 100점</span>
            </div>
          </div>
        </div>
      </section>

      {/* 중단: 겹친 레이더 차트 + 항목별 상세 비교 + 매칭 신청 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-7">
          <CompareRadarChart
            myName={me.name}
            targetName={target.name}
            details={compatibility.details}
          />

          {/* 5대 영역 항목별 비교 테이블 */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">
              5대 영역 항목별 비교 분석
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              내가 설정한 가중치(%)가 높은 영역일수록 총 적합도에 크게 반영됩니다.
            </p>

            <div className="mt-4 space-y-3">
              {compatibility.details.map((item) => (
                <div
                  key={item.category}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-4"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="text-sm font-bold text-slate-900">
                        {item.label}
                      </span>
                      <span className="rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-bold text-rose-700">
                        내 가중치 {item.weight}%
                      </span>
                    </div>
                    <div className="flex items-center gap-3 text-xs">
                      <span className="font-semibold text-rose-600">
                        나 {item.myScore}점
                      </span>
                      <span className="text-slate-300">vs</span>
                      <span className="font-semibold text-blue-600">
                        상대 {item.targetScore}점
                      </span>
                      <span className="rounded-full bg-white px-2 py-0.5 font-bold text-slate-700 ring-1 ring-slate-200">
                        일치도 {Math.round(item.similarity)}%
                      </span>
                    </div>
                  </div>
                  <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-slate-200">
                    <div
                      style={{ width: `${item.similarity}%` }}
                      className={`h-full rounded-full transition-all ${
                        item.similarity >= 80
                          ? "bg-emerald-500"
                          : item.similarity >= 60
                            ? "bg-amber-500"
                            : "bg-rose-500"
                      }`}
                    />
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>

        {/* 우측: 매칭 신청 + 직전 학기 룸메이트 리뷰 */}
        <aside className="space-y-6 lg:col-span-5">
          {/* 매칭 신청 박스 */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <h2 className="text-base font-bold text-slate-900">
              룸메이트 매칭 신청
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              성향 비교와 직전 학기 리뷰를 확인한 뒤 매칭을 신청하세요. 상대방이
              수락하면 이번 학기 룸메이트로 최종 확정됩니다.
            </p>

            <div className="mt-4">
              <MatchRequestButton
                targetId={target.id}
                targetName={target.name}
                initialState={pairRequestState}
                disabled={requestDisabled}
                disabledReason={disabledReason}
                inlineForm
              />
            </div>
          </section>

          {/* 직전 학기 룸메이트 리뷰 (정량 평점 + 텍스트 리뷰) */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900">
                  직전 학기({previousSemester}) 룸메이트 리뷰
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  직전 학기 정량 평점은 점수 보정(30%)에 반영되며, 텍스트 리뷰는
                  참고용으로 제공됩니다.
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-700">
                총 {reviews.length}건
              </span>
            </div>

            {reviews.length === 0 || !reviewAverages ? (
              <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
                <Star className="mx-auto h-6 w-6 text-slate-400" />
                <p className="mt-2 text-sm font-semibold text-slate-700">
                  직전 학기 룸메이트 리뷰가 없습니다
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  신규 기숙사 입사생이거나 직전 학기 리뷰가 등록되지 않아 본인
                  설문 원점수(100%)가 반영되어 있습니다.
                </p>
              </div>
            ) : (
              <div className="mt-5 space-y-5">
                {/* 5대 영역 정량 평점 평균 */}
                <div className="rounded-xl border border-indigo-100 bg-indigo-50/50 p-4">
                  <p className="text-xs font-bold text-indigo-900">
                    직전 학기 5대 영역 정량 평점 평균
                  </p>
                  <div className="mt-3 grid grid-cols-5 gap-1.5 text-center">
                    {TRAIT_ORDER.map((category) => (
                      <div
                        key={category}
                        className="rounded-lg bg-white px-1 py-2 shadow-2xs ring-1 ring-indigo-100"
                      >
                        <p className="text-[11px] font-medium text-slate-500">
                          {TRAIT_METADATA[category].label}
                        </p>
                        <p className="mt-0.5 text-sm font-bold text-indigo-700">
                          {score100ToRating5(reviewAverages[category]).toFixed(1)}
                        </p>
                        <p className="text-[10px] text-slate-400">
                          ({reviewAverages[category]}점)
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* 참고용 텍스트 리뷰 목록 */}
                <div className="space-y-3">
                  <p className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                    <MessageSquareQuote className="h-4 w-4 text-slate-500" />
                    텍스트 리뷰 (참고용)
                  </p>
                  {reviews.map((review, index) => {
                    const updatedLabel = new Intl.DateTimeFormat("ko-KR", {
                      year: "numeric",
                      month: "short",
                      day: "numeric",
                      timeZone: "Asia/Seoul",
                    }).format(new Date(review.updated_at || review.created_at));

                    return (
                      <article
                        key={review.id}
                        className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                      >
                        <div className="flex items-center justify-between text-xs text-slate-500">
                          <span className="font-semibold text-slate-700">
                            직전 학기 룸메이트 #{index + 1}
                          </span>
                          <span>{updatedLabel}</span>
                        </div>
                        <p className="mt-2 text-sm leading-relaxed text-slate-800">
                          {review.comment?.trim()
                            ? review.comment
                            : "텍스트 코멘트 없이 정량 평점만 등록되었습니다."}
                        </p>
                        <div className="mt-3 flex flex-wrap gap-1.5 text-[11px] text-slate-600">
                          <span className="rounded bg-white px-2 py-0.5 ring-1 ring-slate-200">
                            수면 {Number(review.sleep_score)}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 ring-1 ring-slate-200">
                            청결 {Number(review.clean_score)}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 ring-1 ring-slate-200">
                            소음 {Number(review.noise_score)}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 ring-1 ring-slate-200">
                            활동 {Number(review.active_score)}
                          </span>
                          <span className="rounded bg-white px-2 py-0.5 ring-1 ring-slate-200">
                            냉난방 {Number(review.temp_score)}
                          </span>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
