"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Award,
  ChevronDown,
  Loader2,
  Radar,
  RefreshCw,
  Sparkles,
  Users,
} from "lucide-react";
import {
  AI_RECOMMENDATION_TOP_N,
  GENDER_LABELS,
  TRAIT_METADATA,
  TRAIT_ORDER,
} from "@/lib/constants/domain";
import type {
  RecommendedCandidate,
  RecommendResponsePayload,
} from "@/lib/domain/matching";
import { MatchRequestButton } from "./MatchRequestButton";

interface RecommendationSectionProps {
  semester: string;
}

export function RecommendationSection({
  semester,
}: RecommendationSectionProps) {
  const [items, setItems] = useState<RecommendedCandidate[]>([]);
  const [totalCandidates, setTotalCandidates] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const fetchRecommendations = useCallback(
    async (offset: number, append: boolean) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setErrorMessage(null);

      try {
        const res = await fetch(
          `/api/match/recommend?offset=${offset}&limit=${AI_RECOMMENDATION_TOP_N}`,
          { cache: "no-store" }
        );
        const data = await res.json();

        if (!res.ok) {
          setErrorMessage(
            data.message ?? "AI 추천 후보를 불러오는 중 오류가 발생했습니다."
          );
          return;
        }

        const payload = data as RecommendResponsePayload;
        setTotalCandidates(payload.totalCandidates);
        setHasMore(payload.hasMore);
        setItems((prev) =>
          append ? [...prev, ...payload.items] : payload.items
        );
      } catch {
        setErrorMessage(
          "네트워크 오류로 AI 추천 목록을 불러오지 못했습니다. 다시 시도해 주세요."
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    []
  );

  useEffect(() => {
    fetchRecommendations(0, false);
  }, [fetchRecommendations]);

  const handleLoadMore = () => {
    if (!hasMore || loadingMore) return;
    fetchRecommendations(items.length, true);
  };

  const handleRefresh = () => {
    fetchRecommendations(0, false);
  };

  const handleMarkRequested = (targetId: string) => {
    setItems((prev) =>
      prev.map((item) =>
        item.id === targetId
          ? { ...item, requestState: "SENT_PENDING" }
          : item
      )
    );
  };

  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
              <Sparkles className="h-3.5 w-3.5" />
              AI 적합도 TOP 3
            </span>
            <span className="text-xs font-medium text-slate-500">
              {semester}학기 · 하드 필터 통과 후보 {totalCandidates}명
            </span>
          </div>
          <h2 className="mt-1.5 text-lg font-bold text-slate-900">
            나와 가장 잘 맞는 추천 룸메이트
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            성별·흡연 여부와 웹메일 인증을 통과한 미매칭 학생 중 내 5대 가중치
            기준 상위 후보입니다.
          </p>
        </div>

        <button
          type="button"
          onClick={handleRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
          />
          새로고침
        </button>
      </div>

      {errorMessage && (
        <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {loading ? (
        <div className="mt-5 grid grid-cols-1 gap-4">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-44 animate-pulse rounded-2xl border border-slate-200 bg-slate-50 p-5"
            />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-10 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-slate-400 shadow-xs ring-1 ring-slate-200">
            <Users className="h-6 w-6" />
          </div>
          <h3 className="mt-3 text-sm font-bold text-slate-900">
            현재 조건에 일치하는 추천 후보가 없습니다
          </h3>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            동일한 성별·흡연 여부 조건의 재학생이 이번 학기 설문을 완료하면
            자동으로 AI 추천 목록에 표시됩니다.
          </p>
        </div>
      ) : (
        <div className="mt-5 space-y-4">
          {items.map((candidate) => (
            <article
              key={candidate.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-rose-200 hover:shadow-sm"
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        candidate.rank === 1
                          ? "bg-rose-600 text-white"
                          : candidate.rank <= 3
                            ? "bg-slate-900 text-white"
                            : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      <Award className="h-3.5 w-3.5" />
                      {candidate.rank <= 3
                        ? `AI 추천 ${candidate.rank}위`
                        : `차순위 ${candidate.rank}위`}
                    </span>
                    <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                      {GENDER_LABELS[candidate.gender]} ·{" "}
                      {candidate.isSmoker ? "흡연" : "비흡연"}
                    </span>
                    {candidate.reviewApplied && (
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
                        직전 학기 리뷰 {candidate.prevReviewCount}건 반영
                      </span>
                    )}
                  </div>

                  <div>
                    <h3 className="text-base font-bold text-slate-900">
                      {candidate.name}
                      <span className="ml-2 text-xs font-medium text-slate-500">
                        {[candidate.department, candidate.studentIdPrefix]
                          .filter(Boolean)
                          .join(" · ") || "동서대학교 재학생"}
                      </span>
                    </h3>
                    {candidate.bio && (
                      <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-slate-600">
                        “{candidate.bio}”
                      </p>
                    )}
                  </div>

                  {/* 주요 일치 강점 태그 */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {candidate.topMatchTraits.map((trait) => (
                      <span
                        key={trait.category}
                        className="rounded-md bg-rose-50/80 px-2 py-0.5 text-[11px] font-semibold text-rose-700"
                      >
                        {trait.label} {Math.round(trait.similarity)}% 일치
                      </span>
                    ))}
                  </div>
                </div>

                {/* 매칭 정확도(적합도) 배지 */}
                <div className="flex shrink-0 flex-row items-center justify-between gap-3 rounded-xl border border-rose-100 bg-rose-50/50 px-4 py-3 sm:flex-col sm:items-end">
                  <span className="text-xs font-semibold text-rose-700">
                    매칭 적합도
                  </span>
                  <div className="flex items-baseline gap-0.5">
                    <span className="text-2xl font-extrabold tracking-tight text-rose-600">
                      {candidate.compatibilityScore.toFixed(1)}
                    </span>
                    <span className="text-xs font-bold text-rose-500">%</span>
                  </div>
                </div>
              </div>

              {/* 5대 영역 요약 미니 바 */}
              <div className="mt-4 grid grid-cols-5 gap-2 rounded-xl bg-slate-50 p-3 text-center">
                {TRAIT_ORDER.map((category) => (
                  <div key={category}>
                    <p className="text-[11px] font-medium text-slate-500">
                      {TRAIT_METADATA[category].label}
                    </p>
                    <p className="mt-0.5 text-xs font-bold text-slate-900">
                      {candidate.scores[category]}점
                    </p>
                  </div>
                ))}
              </div>

              {/* 액션 버튼: 성향 상세비교 / 매칭 신청 */}
              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Link
                  href={`/compare/${candidate.id}`}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
                >
                  <Radar className="h-4 w-4 text-rose-600" />
                  성향 상세비교 · 리뷰
                </Link>

                <MatchRequestButton
                  targetId={candidate.id}
                  targetName={candidate.name}
                  initialState={candidate.requestState}
                  onRequested={() => handleMarkRequested(candidate.id)}
                />
              </div>
            </article>
          ))}

          {hasMore && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
              >
                {loadingMore ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <ChevronDown className="h-4 w-4" />
                )}
                {loadingMore
                  ? "차순위 후보 불러오는 중..."
                  : `차순위 후보 더 보기 (${items.length} / ${totalCandidates}명)`}
              </button>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
