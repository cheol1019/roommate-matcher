import type {
  FeedbackCategory,
  FeedbackStatus,
  GenderType,
  MatchRequestStatus,
  MatchingStatus,
  TraitCategory,
  TraitWeights,
} from "@/types/domain";

export const DSU_EMAIL_DOMAIN = "@dsu.ac.kr" as const;

export const WEIGHT_TOTAL_PERCENT = 100 as const;

export const DEFAULT_TRAIT_WEIGHTS: TraitWeights = {
  sleep_weight: 20,
  clean_weight: 20,
  noise_weight: 20,
  active_weight: 20,
  temp_weight: 20,
};

export const CURRENT_SEMESTER =
  process.env.NEXT_PUBLIC_CURRENT_SEMESTER?.trim() || "2027-1";

export const SURVEY_DEADLINE_ISO =
  process.env.NEXT_PUBLIC_SURVEY_DEADLINE?.trim() ||
  "2026-12-20T23:59:59+09:00";

export function getPreviousSemester(semester: string): string {
  const match = /^(\d{4})-([12])$/.exec(semester.trim());
  if (!match) {
    return "2026-2";
  }
  const year = Number(match[1]);
  const term = Number(match[2]);
  return term === 1 ? `${year - 1}-2` : `${year}-1`;
}

export function getNextSemester(semester: string): string {
  const match = /^(\d{4})-([12])$/.exec(semester.trim());
  if (!match) {
    return CURRENT_SEMESTER;
  }
  const year = Number(match[1]);
  const term = Number(match[2]);
  return term === 1 ? `${year}-2` : `${year + 1}-1`;
}

export function getSurveyDeadlineInfo(now: Date = new Date()) {
  const deadline = new Date(SURVEY_DEADLINE_ISO);
  const diffMs = deadline.getTime() - now.getTime();
  const daysRemaining = Math.ceil(diffMs / (1000 * 60 * 60 * 24));
  const isExpired = diffMs < 0;

  const formattedDate = new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    weekday: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Asia/Seoul",
  }).format(deadline);

  return {
    semester: CURRENT_SEMESTER,
    previousSemester: getPreviousSemester(CURRENT_SEMESTER),
    deadlineIso: SURVEY_DEADLINE_ISO,
    formattedDate,
    daysRemaining,
    isExpired,
  };
}

export const SCORE_BLEND_RATIO = {
  RAW_SURVEY: 0.7,
  PREV_SEMESTER_REVIEW: 0.3,
} as const;

export const AI_RECOMMENDATION_TOP_N = 3 as const;

export const TRAIT_METADATA: Record<
  TraitCategory,
  {
    key: TraitCategory;
    label: string;
    description: string;
    weightColumn: `${TraitCategory}_weight`;
  }
> = {
  sleep: {
    key: "sleep",
    label: "수면",
    description: "평소 취침 시간대 및 수면 패턴",
    weightColumn: "sleep_weight",
  },
  clean: {
    key: "clean",
    label: "청결",
    description: "방 정리 및 정기 청소 주기",
    weightColumn: "clean_weight",
  },
  noise: {
    key: "noise",
    label: "소음",
    description: "생활 소음 민감도 및 실내 통화 빈도 평균",
    weightColumn: "noise_weight",
  },
  active: {
    key: "active",
    label: "활동시간",
    description: "평균 기숙사 귀가 및 주요 실내 활동 시간",
    weightColumn: "active_weight",
  },
  temp: {
    key: "temp",
    label: "냉난방",
    description: "실내 에어컨 및 난방 온도 선호도",
    weightColumn: "temp_weight",
  },
};

export const TRAIT_ORDER: TraitCategory[] = [
  "sleep",
  "clean",
  "noise",
  "active",
  "temp",
];

export const MATCHING_STATUS_LABELS: Record<MatchingStatus, string> = {
  SURVEY_PENDING: "설문 미완료",
  MATCHING_READY: "매칭 대기",
  REQUEST_PENDING: "신청 진행중",
  MATCHED: "매칭 확정",
};

export const GENDER_LABELS: Record<GenderType, string> = {
  MALE: "남성",
  FEMALE: "여성",
};

export const MATCH_REQUEST_STATUS_LABELS: Record<MatchRequestStatus, string> = {
  PENDING: "응답 대기중",
  ACCEPTED: "수락 완료",
  REJECTED: "거절됨",
  CANCELED: "취소됨",
};

export const FEEDBACK_CATEGORY_LABELS: Record<
  FeedbackCategory,
  { label: string; description: string }
> = {
  BUG: {
    label: "오류·버그 제보",
    description: "화면 깨짐, 버튼 미작동, 저장 실패 등 기능 오류",
  },
  MATCHING: {
    label: "매칭·점수 문의",
    description: "적합도 계산, 하드 필터, 추천 후보 관련 문의",
  },
  UX: {
    label: "UI/UX 개선 건의",
    description: "불편한 동선이나 추가되었으면 하는 편의 기능",
  },
  OTHER: {
    label: "기타 문의",
    description: "기숙사 매칭 일정 및 기타 일반 건의사항",
  },
};

export const FEEDBACK_STATUS_LABELS: Record<FeedbackStatus, string> = {
  OPEN: "접수 대기",
  IN_PROGRESS: "확인·처리 중",
  RESOLVED: "처리 완료",
};

export const STUDENT_PROTECTED_PREFIXES = [
  "/dashboard",
  "/survey",
  "/requests",
  "/compare",
  "/reviews",
  "/feedback",
] as const;

export const ADMIN_PROTECTED_PREFIX = "/admin" as const;
