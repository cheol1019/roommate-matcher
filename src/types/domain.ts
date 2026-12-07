export type UserRole = "STUDENT" | "ADMIN";

export type GenderType = "MALE" | "FEMALE";

export type MatchingStatus =
  | "SURVEY_PENDING"
  | "MATCHING_READY"
  | "REQUEST_PENDING"
  | "MATCHED";

export type TraitCategory = "sleep" | "clean" | "noise" | "active" | "temp";

export type MatchRequestStatus =
  | "PENDING"
  | "ACCEPTED"
  | "REJECTED"
  | "CANCELED";

export type MatchType = "STUDENT_REQUEST" | "ADMIN_BATCH";

export type FeedbackCategory = "BUG" | "MATCHING" | "UX" | "OTHER";

export type FeedbackStatus = "OPEN" | "IN_PROGRESS" | "RESOLVED";

export interface TraitScores {
  sleep: number;
  clean: number;
  noise: number;
  active: number;
  temp: number;
}

export interface TraitWeights {
  sleep_weight: number;
  clean_weight: number;
  noise_weight: number;
  active_weight: number;
  temp_weight: number;
}

export interface SurveyQuestionOption {
  value: number;
  label: string;
  score: number;
}
