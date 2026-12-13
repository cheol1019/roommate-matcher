"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Inbox,
  Loader2,
  MessageSquareHeart,
  MessageSquareQuote,
  PenLine,
  Star,
} from "lucide-react";
import {
  TRAIT_METADATA,
  TRAIT_ORDER,
  getNextSemester,
} from "@/lib/constants/domain";
import { rating5ToScore100, score100ToRating5 } from "@/lib/domain/scoring";
import type { TraitCategory, TraitScores } from "@/types/domain";

export interface ReviewTargetMatchView {
  matchResultId: string;
  semester: string;
  roomNumber: string | null;
  matchedAt: string;
  partner: {
    id: string;
    name: string;
    department: string | null;
    studentYear: string | null;
  };
  existingReview: {
    id: string;
    sleepRating: number;
    cleanRating: number;
    noiseRating: number;
    activeRating: number;
    tempRating: number;
    comment: string;
    updatedAt: string;
  } | null;
}

export interface ReceivedReviewView {
  id: string;
  semester: string;
  sleepScore: number;
  cleanScore: number;
  noiseScore: number;
  activeScore: number;
  tempScore: number;
  comment: string | null;
  updatedAt: string;
}

interface ReviewsClientProps {
  currentSemester: string;
  previousSemester: string;
  initialTab?: "WRITE" | "RECEIVED";
  targets: ReviewTargetMatchView[];
  receivedReviews: ReceivedReviewView[];
}

const RATING_LABELS: Record<number, string> = {
  1: "매우 낮음",
  2: "낮은 편",
  3: "보통",
  4: "좋은 편",
  5: "매우 우수",
};

type RatingsState = Record<TraitCategory, number>;

function getInitialRatings(
  target: ReviewTargetMatchView | undefined
): RatingsState {
  if (target?.existingReview) {
    return {
      sleep: Math.max(
        1,
        Math.min(5, Math.round(target.existingReview.sleepRating))
      ),
      clean: Math.max(
        1,
        Math.min(5, Math.round(target.existingReview.cleanRating))
      ),
      noise: Math.max(
        1,
        Math.min(5, Math.round(target.existingReview.noiseRating))
      ),
      active: Math.max(
        1,
        Math.min(5, Math.round(target.existingReview.activeRating))
      ),
      temp: Math.max(
        1,
        Math.min(5, Math.round(target.existingReview.tempRating))
      ),
    };
  }
  return { sleep: 4, clean: 4, noise: 4, active: 4, temp: 4 };
}

export function ReviewsClient({
  currentSemester,
  previousSemester,
  initialTab = "WRITE",
  targets,
  receivedReviews,
}: ReviewsClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"WRITE" | "RECEIVED">(initialTab);
  const [selectedMatchId, setSelectedMatchId] = useState<string>(
    targets[0]?.matchResultId ?? ""
  );

  const selectedTarget = targets.find(
    (t) => t.matchResultId === selectedMatchId
  );

  const [ratings, setRatings] = useState<RatingsState>(() =>
    getInitialRatings(targets[0])
  );
  const [comment, setComment] = useState<string>(
    targets[0]?.existingReview?.comment ?? ""
  );
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleSelectTarget = (target: ReviewTargetMatchView) => {
    setSelectedMatchId(target.matchResultId);
    setRatings(getInitialRatings(target));
    setComment(target.existingReview?.comment ?? "");
    setFeedback(null);
  };

  const handleSubmit = async () => {
    if (!selectedTarget) return;
    setSubmitting(true);
    setFeedback(null);

    try {
      const res = await fetch("/api/reviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          matchResultId: selectedTarget.matchResultId,
          sleepRating: ratings.sleep,
          cleanRating: ratings.clean,
          noiseRating: ratings.noise,
          activeRating: ratings.active,
          tempRating: ratings.temp,
          comment: comment.trim(),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.message ?? "리뷰 저장 중 오류가 발생했습니다.",
        });
        return;
      }

      setFeedback({
        type: "success",
        text: data.message ?? "룸메이트 리뷰가 저장되었습니다.",
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const receivedAverages: TraitScores | null =
    receivedReviews.length > 0
      ? {
          sleep:
            Math.round(
              (receivedReviews.reduce((acc, r) => acc + r.sleepScore, 0) /
                receivedReviews.length) *
                10
            ) / 10,
          clean:
            Math.round(
              (receivedReviews.reduce((acc, r) => acc + r.cleanScore, 0) /
                receivedReviews.length) *
                10
            ) / 10,
          noise:
            Math.round(
              (receivedReviews.reduce((acc, r) => acc + r.noiseScore, 0) /
                receivedReviews.length) *
                10
            ) / 10,
          active:
            Math.round(
              (receivedReviews.reduce((acc, r) => acc + r.activeScore, 0) /
                receivedReviews.length) *
                10
            ) / 10,
          temp:
            Math.round(
              (receivedReviews.reduce((acc, r) => acc + r.tempScore, 0) /
                receivedReviews.length) *
                10
            ) / 10,
        }
      : null;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <p className="text-xs font-semibold text-rose-600">
          상호 룸메이트 평가 · 다음 학기 AI 보정 연동
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">
          룸메이트 리뷰
        </h1>
        <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
          함께 생활한 확정 룸메이트에 대해 5대 영역 정량 평점(1~5점)과 텍스트
          리뷰를 작성하고, 나에게 작성된 리뷰도 확인할 수 있습니다. 같은 사람이
          중복 작성한 경우 가장 최근에 작성된 리뷰만 반영됩니다.
        </p>

        {/* 탭 전환: 리뷰 작성 / 나에게 작성된 리뷰 */}
        <div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setActiveTab("WRITE")}
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === "WRITE"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <PenLine className="h-4 w-4" />
            리뷰 작성
            <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-bold text-slate-700">
              {targets.length}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("RECEIVED")}
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === "RECEIVED"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Inbox className="h-4 w-4" />
            나에게 작성된 리뷰
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                receivedReviews.length > 0
                  ? "bg-rose-600 text-white"
                  : "bg-slate-200 text-slate-700"
              }`}
            >
              {receivedReviews.length}
            </span>
          </button>
        </div>
      </section>

      {activeTab === "RECEIVED" ? (
        <section className="space-y-5">
          {receivedReviews.length === 0 || !receivedAverages ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
              <MessageSquareQuote className="mx-auto h-9 w-9 text-slate-300" />
              <h2 className="mt-3 text-base font-bold text-slate-900">
                아직 나에게 작성된 룸메이트 리뷰가 없습니다
              </h2>
              <p className="mt-1.5 text-sm text-slate-500">
                함께 생활한 룸메이트가 리뷰를 등록하면 이곳에서 5대 영역 정량
                평점과 텍스트 리뷰를 바로 확인할 수 있습니다.
              </p>
            </div>
          ) : (
            <>
              {/* 나에게 작성된 리뷰 5대 영역 평균 요약 */}
              <div className="rounded-2xl border border-indigo-200 bg-indigo-50/50 p-6 shadow-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-base font-bold text-indigo-950">
                      나에게 작성된 5대 영역 평균 평점
                    </h2>
                    <p className="mt-0.5 text-xs text-indigo-800/80">
                      동일 작성자 중복 리뷰는 가장 최근 작성본 1건만 집계되며,
                      직전 학기({previousSemester}) 리뷰는 {currentSemester}학기
                      성향 점수에 30% 반영됩니다.
                    </p>
                  </div>
                  <span className="rounded-full bg-white px-3 py-1 text-xs font-bold text-indigo-700 ring-1 ring-indigo-200">
                    총 {receivedReviews.length}명 작성
                  </span>
                </div>

                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-5">
                  {TRAIT_ORDER.map((category) => (
                    <div
                      key={category}
                      className="rounded-xl bg-white p-3.5 text-center shadow-2xs ring-1 ring-indigo-100"
                    >
                      <p className="text-xs font-semibold text-slate-500">
                        {TRAIT_METADATA[category].label}
                      </p>
                      <p className="mt-1 text-lg font-extrabold text-indigo-700">
                        {score100ToRating5(receivedAverages[category]).toFixed(1)}
                        <span className="ml-0.5 text-xs font-semibold text-slate-400">
                          / 5.0
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] font-medium text-slate-500">
                        ({receivedAverages[category]}점)
                      </p>
                    </div>
                  ))}
                </div>
              </div>

              {/* 나에게 작성된 개별 리뷰 목록 */}
              <div className="space-y-3">
                {receivedReviews.map((review, index) => {
                  const updatedLabel = new Intl.DateTimeFormat("ko-KR", {
                    year: "numeric",
                    month: "short",
                    day: "numeric",
                    hour: "2-digit",
                    minute: "2-digit",
                    hour12: false,
                    timeZone: "Asia/Seoul",
                  }).format(new Date(review.updatedAt));

                  return (
                    <article
                      key={review.id}
                      className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-bold text-white">
                            {review.semester}학기
                          </span>
                          <span className="text-sm font-bold text-slate-800">
                            룸메이트 #{index + 1}
                          </span>
                          {review.semester === previousSemester && (
                            <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                              현재 학기 30% 보정 반영
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-slate-400">
                          최종 작성: {updatedLabel}
                        </span>
                      </div>

                      <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                        {review.comment?.trim()
                          ? review.comment
                          : "텍스트 코멘트 없이 정량 평점만 등록되었습니다."}
                      </p>

                      <div className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 sm:grid-cols-5">
                        {[
                          { label: "수면", score: review.sleepScore },
                          { label: "청결", score: review.cleanScore },
                          { label: "소음", score: review.noiseScore },
                          { label: "활동시간", score: review.activeScore },
                          { label: "냉난방", score: review.tempScore },
                        ].map((item) => (
                          <div
                            key={item.label}
                            className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-1.5 text-xs"
                          >
                            <span className="font-medium text-slate-500">
                              {item.label}
                            </span>
                            <span className="inline-flex items-center gap-0.5 font-bold text-slate-900">
                              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                              {score100ToRating5(item.score).toFixed(1)}
                            </span>
                          </div>
                        ))}
                      </div>
                    </article>
                  );
                })}
              </div>
            </>
          )}
        </section>
      ) : targets.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <MessageSquareHeart className="mx-auto h-9 w-9 text-slate-300" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            리뷰를 작성할 수 있는 확정 룸메이트가 없습니다
          </h2>
          <p className="mt-1.5 text-sm text-slate-500">
            {previousSemester}학기 또는 {currentSemester}학기에 최종 확정된
            룸메이트 매칭이 있어야 리뷰를 작성할 수 있습니다.
          </p>
          <Link
            href="/dashboard"
            className="mt-5 inline-flex items-center rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
          >
            대시보드로 돌아가기
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* 좌측: 리뷰 대상 확정 룸메이트 선택 목록 */}
          <aside className="space-y-3 lg:col-span-4">
            <h2 className="text-sm font-bold text-slate-800">
              확정 룸메이트 목록 ({targets.length}건)
            </h2>
            {targets.map((target) => {
              const isSelected = target.matchResultId === selectedMatchId;
              const isWritten = Boolean(target.existingReview);
              return (
                <button
                  key={target.matchResultId}
                  type="button"
                  onClick={() => handleSelectTarget(target)}
                  className={`w-full rounded-2xl border p-4 text-left transition ${
                    isSelected
                      ? "border-rose-600 bg-rose-50/50 ring-2 ring-rose-600/20"
                      : "border-slate-200 bg-white hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-white">
                      {target.semester}학기
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                        isWritten
                          ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                          : "bg-amber-50 text-amber-800 ring-1 ring-amber-200"
                      }`}
                    >
                      {isWritten ? "작성 완료" : "미작성"}
                    </span>
                  </div>
                  <p className="mt-2 text-base font-bold text-slate-900">
                    {target.partner.name}님
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    {[
                      target.partner.department,
                      target.partner.studentYear,
                      target.roomNumber ? `${target.roomNumber}호` : null,
                    ]
                      .filter(Boolean)
                      .join(" · ") || "확정 룸메이트"}
                  </p>
                </button>
              );
            })}
          </aside>

          {/* 우측: 5대 영역 1~5점 평점 + 텍스트 리뷰 폼 */}
          {selectedTarget && (
            <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-8">
              <div className="border-b border-slate-100 pb-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="text-lg font-bold text-slate-900">
                    {selectedTarget.semester}학기 룸메이트 ·{" "}
                    {selectedTarget.partner.name}님 리뷰
                  </h2>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
                    {getNextSemester(selectedTarget.semester)}학기 보정(30%) 반영
                  </span>
                </div>
                <p className="mt-1 text-xs text-slate-500">
                  각 영역별 1~5점을 선택하면 20~100점 스케일로 환산되어
                  저장됩니다.
                  {selectedTarget.existingReview &&
                    " 다시 저장하면 가장 최근 작성본으로 덮어써집니다."}
                </p>
              </div>

              {feedback && (
                <div
                  role="alert"
                  className={`flex items-start gap-2.5 rounded-xl border p-4 text-sm ${
                    feedback.type === "success"
                      ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                      : "border-rose-200 bg-rose-50 text-rose-800"
                  }`}
                >
                  {feedback.type === "success" ? (
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                  ) : (
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                  )}
                  <span>{feedback.text}</span>
                </div>
              )}

              {/* 5대 영역 1~5점 평점 선택 */}
              <div className="space-y-3">
                {TRAIT_ORDER.map((category) => {
                  const meta = TRAIT_METADATA[category];
                  const selectedRating = ratings[category];
                  return (
                    <div
                      key={category}
                      className="rounded-xl border border-slate-200 bg-slate-50/60 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-sm font-bold text-slate-900">
                            {meta.label}
                          </p>
                          <p className="text-xs text-slate-500">
                            {meta.description}
                          </p>
                        </div>
                        <div className="text-right">
                          <span className="text-sm font-bold text-rose-600">
                            {selectedRating}.0 / 5.0점
                          </span>
                          <span className="ml-1.5 text-xs text-slate-500">
                            ({rating5ToScore100(selectedRating)}점 ·{" "}
                            {RATING_LABELS[selectedRating]})
                          </span>
                        </div>
                      </div>

                      <div className="mt-3 grid grid-cols-5 gap-2">
                        {[1, 2, 3, 4, 5].map((value) => {
                          const active = selectedRating === value;
                          return (
                            <button
                              key={value}
                              type="button"
                              onClick={() =>
                                setRatings((prev) => ({
                                  ...prev,
                                  [category]: value,
                                }))
                              }
                              className={`flex flex-col items-center justify-center gap-1 rounded-xl border py-2.5 text-xs font-semibold transition ${
                                active
                                  ? "border-rose-600 bg-rose-600 text-white shadow-xs"
                                  : "border-slate-200 bg-white text-slate-700 hover:border-rose-300 hover:bg-rose-50/40"
                              }`}
                            >
                              <div className="flex items-center gap-0.5">
                                <Star
                                  className={`h-3.5 w-3.5 ${
                                    active
                                      ? "fill-white text-white"
                                      : "fill-amber-400 text-amber-400"
                                  }`}
                                />
                                <span>{value}점</span>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* 텍스트 리뷰 입력 */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label
                    htmlFor="review-comment"
                    className="text-sm font-bold text-slate-800"
                  >
                    텍스트 리뷰 (상세 비교 화면 참고용)
                  </label>
                  <span className="text-xs text-slate-400">
                    {comment.length} / 500자
                  </span>
                </div>
                <textarea
                  id="review-comment"
                  rows={4}
                  maxLength={500}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="함께 지내며 좋았던 점이나 배려가 돋보였던 생활 습관을 솔직하고 정중하게 남겨 주세요."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/20"
                />
                <p className="text-xs text-slate-500">
                  ※ 텍스트 리뷰는 익명으로 표시되며, 상대방 본인의 받은 리뷰
                  화면과 다음 학기 후보자들의 상세 비교 화면에 참고용으로
                  제공됩니다.
                </p>
              </div>

              <div className="flex items-center justify-between border-t border-slate-100 pt-4">
                <p className="text-xs text-slate-500">
                  평균 평점:{" "}
                  <strong className="text-slate-900">
                    {score100ToRating5(
                      (rating5ToScore100(ratings.sleep) +
                        rating5ToScore100(ratings.clean) +
                        rating5ToScore100(ratings.noise) +
                        rating5ToScore100(ratings.active) +
                        rating5ToScore100(ratings.temp)) /
                        5
                    ).toFixed(1)}{" "}
                    / 5.0점
                  </strong>
                </p>
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-6 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                  {submitting
                    ? "저장 중..."
                    : selectedTarget.existingReview
                      ? "최신 리뷰로 수정 저장"
                      : "리뷰 저장하기"}
                </button>
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
