import {
  SCORE_BLEND_RATIO,
  TRAIT_METADATA,
  TRAIT_ORDER,
  WEIGHT_TOTAL_PERCENT,
} from "@/lib/constants/domain";
import type {
  RoommateReviewRow,
  SurveyQuestionRow,
  UserProfileRow,
} from "@/types/database";
import type { TraitCategory, TraitScores, TraitWeights } from "@/types/domain";

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * 룸메이트 5대 영역 정량 평점(1~5점)을 0~100점 스케일로 변환합니다.
 * 1점=20점, 2점=40점, 3점=60점, 4점=80점, 5점=100점
 */
export function rating5ToScore100(rating: number): number {
  const clamped = Math.max(1, Math.min(5, rating));
  return round2(clamped * 20);
}

/**
 * 0~100점 스케일 평점을 5점 만점 표기로 변환합니다.
 */
export function score100ToRating5(score: number): number {
  const clamped = Math.max(0, Math.min(100, score));
  return Math.round((clamped / 20) * 10) / 10;
}

/**
 * 동일 작성자(reviewer_id)가 같은 대상에게 중복 작성한 리뷰가 있을 경우
 * 가장 최근에 작성/수정된(updated_at / created_at 기준) 1건만 남깁니다.
 */
export function deduplicateLatestReviewsByReviewer<
  T extends { reviewer_id: string; updated_at: string; created_at: string },
>(reviews: T[]): T[] {
  const sorted = [...reviews].sort((a, b) => {
    const timeA = new Date(a.updated_at || a.created_at).getTime();
    const timeB = new Date(b.updated_at || b.created_at).getTime();
    if (timeB !== timeA) return timeB - timeA;
    return (
      new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    );
  });

  const seen = new Set<string>();
  const latestOnly: T[] = [];
  for (const review of sorted) {
    if (seen.has(review.reviewer_id)) continue;
    seen.add(review.reviewer_id);
    latestOnly.push(review);
  }
  return latestOnly;
}

export function getWeightTotal(weights: TraitWeights): number {
  return (
    weights.sleep_weight +
    weights.clean_weight +
    weights.noise_weight +
    weights.active_weight +
    weights.temp_weight
  );
}

export function isWeightSumValid(weights: TraitWeights): boolean {
  return getWeightTotal(weights) === WEIGHT_TOTAL_PERCENT;
}

export interface AnswerMap {
  [questionId: string]: number;
}

/**
 * 설문 문항과 사용자 응답으로부터 5대 성향 원점수(0~100)를 산출합니다.
 * - 소음(noise)처럼 동일 영역에 2개 이상 문항(소음 민감도 + 실내 통화 빈도)이 있는 경우 산술 평균을 계산합니다.
 */
export function calculateRawTraitScores(
  questions: Pick<SurveyQuestionRow, "id" | "category" | "options">[],
  answers: AnswerMap
): {
  rawScores: TraitScores;
  resolvedResponses: Array<{
    questionId: string;
    selectedValue: number;
    score: number;
  }>;
} {
  const buckets: Record<TraitCategory, number[]> = {
    sleep: [],
    clean: [],
    noise: [],
    active: [],
    temp: [],
  };

  const resolvedResponses: Array<{
    questionId: string;
    selectedValue: number;
    score: number;
  }> = [];

  for (const question of questions) {
    const selectedValue = answers[question.id];
    if (typeof selectedValue !== "number") {
      continue;
    }

    const matchedOption = question.options.find(
      (opt) => opt.value === selectedValue
    );
    if (!matchedOption) {
      continue;
    }

    buckets[question.category].push(matchedOption.score);
    resolvedResponses.push({
      questionId: question.id,
      selectedValue,
      score: matchedOption.score,
    });
  }

  const rawScores: TraitScores = {
    sleep: 50,
    clean: 50,
    noise: 50,
    active: 50,
    temp: 50,
  };

  for (const category of TRAIT_ORDER) {
    const scores = buckets[category];
    if (scores.length > 0) {
      const avg = scores.reduce((acc, cur) => acc + cur, 0) / scores.length;
      rawScores[category] = round2(avg);
    }
  }

  return { rawScores, resolvedResponses };
}

/**
 * 직전 학기 룸메이트 정량 평점이 존재하는 경우
 * 최종 성향 점수 = 본인 설문 원점수(70%) + 직전 학기 룸메이트 5대 영역 평점(30%) 공식으로 보정합니다.
 */
export function calculateFinalTraitScores(
  rawScores: TraitScores,
  prevSemesterReviews: Pick<
    RoommateReviewRow,
    "sleep_score" | "clean_score" | "noise_score" | "active_score" | "temp_score"
  >[]
): {
  finalScores: TraitScores;
  reviewApplied: boolean;
} {
  if (prevSemesterReviews.length === 0) {
    return {
      finalScores: { ...rawScores },
      reviewApplied: false,
    };
  }

  const count = prevSemesterReviews.length;
  const reviewAvg: TraitScores = {
    sleep:
      prevSemesterReviews.reduce((s, r) => s + Number(r.sleep_score), 0) / count,
    clean:
      prevSemesterReviews.reduce((s, r) => s + Number(r.clean_score), 0) / count,
    noise:
      prevSemesterReviews.reduce((s, r) => s + Number(r.noise_score), 0) / count,
    active:
      prevSemesterReviews.reduce((s, r) => s + Number(r.active_score), 0) / count,
    temp:
      prevSemesterReviews.reduce((s, r) => s + Number(r.temp_score), 0) / count,
  };

  const blend = (raw: number, rev: number) =>
    round2(
      raw * SCORE_BLEND_RATIO.RAW_SURVEY +
        rev * SCORE_BLEND_RATIO.PREV_SEMESTER_REVIEW
    );

  return {
    finalScores: {
      sleep: blend(rawScores.sleep, reviewAvg.sleep),
      clean: blend(rawScores.clean, reviewAvg.clean),
      noise: blend(rawScores.noise, reviewAvg.noise),
      active: blend(rawScores.active, reviewAvg.active),
      temp: blend(rawScores.temp, reviewAvg.temp),
    },
    reviewApplied: true,
  };
}

export function extractFinalScores(
  profile: Pick<
    UserProfileRow,
    "final_sleep" | "final_clean" | "final_noise" | "final_active" | "final_temp"
  >
): TraitScores {
  return {
    sleep: Number(profile.final_sleep),
    clean: Number(profile.final_clean),
    noise: Number(profile.final_noise),
    active: Number(profile.final_active),
    temp: Number(profile.final_temp),
  };
}

export function extractRawScores(
  profile: Pick<
    UserProfileRow,
    "raw_sleep" | "raw_clean" | "raw_noise" | "raw_active" | "raw_temp"
  >
): TraitScores {
  return {
    sleep: Number(profile.raw_sleep),
    clean: Number(profile.raw_clean),
    noise: Number(profile.raw_noise),
    active: Number(profile.raw_active),
    temp: Number(profile.raw_temp),
  };
}

export interface TraitCompatibilityDetail {
  category: TraitCategory;
  label: string;
  myScore: number;
  targetScore: number;
  diff: number;
  similarity: number;
  weight: number;
}

export interface CompatibilityResult {
  score: number;
  details: TraitCompatibilityDetail[];
  topMatchTraits: TraitCompatibilityDetail[];
}

/**
 * 내 5대 영역 가중치(합계 100%)와 본인·상대방의 5대 최종 성향 점수 차이를 이용해
 * 100점 만점 적합도를 계산합니다.
 *   적합도 = Σ (100 - |내 점수 - 상대 점수|) * (가중치 / 100)
 */
export function calculateCompatibility(
  myScores: TraitScores,
  targetScores: TraitScores,
  myWeights: TraitWeights
): CompatibilityResult {
  const weightSum = getWeightTotal(myWeights);
  const divisor = weightSum > 0 ? weightSum : WEIGHT_TOTAL_PERCENT;

  let weightedTotal = 0;
  const details: TraitCompatibilityDetail[] = TRAIT_ORDER.map((category) => {
    const meta = TRAIT_METADATA[category];
    const myScore = round2(myScores[category]);
    const targetScore = round2(targetScores[category]);
    const diff = round2(Math.abs(myScore - targetScore));
    const similarity = round2(Math.max(0, 100 - diff));
    const weight = myWeights[meta.weightColumn];

    weightedTotal += (similarity * weight) / divisor;

    return {
      category,
      label: meta.label,
      myScore,
      targetScore,
      diff,
      similarity,
      weight,
    };
  });

  const topMatchTraits = [...details]
    .sort((a, b) => {
      if (b.similarity !== a.similarity) return b.similarity - a.similarity;
      return b.weight - a.weight;
    })
    .slice(0, 2);

  return {
    score: Math.round(weightedTotal * 10) / 10,
    details,
    topMatchTraits,
  };
}
