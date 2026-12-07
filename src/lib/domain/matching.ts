import type { GenderType, MatchingStatus, TraitScores } from "@/types/domain";
import type { TraitCompatibilityDetail } from "./scoring";

export type PairRequestState = "NONE" | "SENT_PENDING" | "RECEIVED_PENDING";

export interface RecommendedCandidate {
  id: string;
  rank: number;
  name: string;
  department: string | null;
  studentIdPrefix: string | null;
  gender: GenderType;
  isSmoker: boolean;
  matchingStatus: MatchingStatus;
  compatibilityScore: number;
  scores: TraitScores;
  bio: string | null;
  reviewApplied: boolean;
  prevReviewCount: number;
  topMatchTraits: Pick<
    TraitCompatibilityDetail,
    "category" | "label" | "similarity" | "weight"
  >[];
  requestState: PairRequestState;
  requestId: string | null;
}

export interface RecommendResponsePayload {
  semester: string;
  previousSemester: string;
  totalCandidates: number;
  offset: number;
  limit: number;
  hasMore: boolean;
  items: RecommendedCandidate[];
}

export function formatStudentYearBadge(studentId: string | null): string | null {
  if (!studentId || studentId.length < 4) return null;
  const year = studentId.slice(2, 4);
  if (!/^\d{2}$/.test(year)) return null;
  return `${year}학번`;
}
