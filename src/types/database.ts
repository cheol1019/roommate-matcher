import type {
  FeedbackCategory,
  FeedbackStatus,
  GenderType,
  MatchRequestStatus,
  MatchType,
  MatchingStatus,
  SurveyQuestionOption,
  TraitCategory,
  UserRole,
} from "./domain";

export interface UserRow {
  id: string;
  email: string;
  name: string;
  student_id: string | null;
  department: string | null;
  gender: GenderType | null;
  is_smoker: boolean;
  role: UserRole;
  matching_status: MatchingStatus;
  email_verified: boolean;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SurveyQuestionRow {
  id: string;
  code: string;
  category: TraitCategory;
  sub_metric: string;
  question_text: string;
  description: string | null;
  options: SurveyQuestionOption[];
  display_order: number;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface SurveyResponseRow {
  id: string;
  user_id: string;
  question_id: string;
  semester: string;
  selected_value: number;
  score: number;
  created_at: string;
  updated_at: string;
}

export interface UserWeightRow {
  id: string;
  user_id: string;
  sleep_weight: number;
  clean_weight: number;
  noise_weight: number;
  active_weight: number;
  temp_weight: number;
  created_at: string;
  updated_at: string;
}

export interface UserProfileRow {
  id: string;
  user_id: string;
  semester: string;
  raw_sleep: number;
  raw_clean: number;
  raw_noise: number;
  raw_active: number;
  raw_temp: number;
  final_sleep: number;
  final_clean: number;
  final_noise: number;
  final_active: number;
  final_temp: number;
  review_applied: boolean;
  source_review_semester: string | null;
  bio: string | null;
  created_at: string;
  updated_at: string;
}

export interface MatchRequestRow {
  id: string;
  semester: string;
  sender_id: string;
  receiver_id: string;
  compatibility_score: number | null;
  status: MatchRequestStatus;
  message: string | null;
  responded_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface MatchResultRow {
  id: string;
  semester: string;
  user_a_id: string;
  user_b_id: string;
  match_type: MatchType;
  compatibility_score: number | null;
  room_number: string | null;
  matched_at: string;
  created_at: string;
  updated_at: string;
}

export interface RoommateReviewRow {
  id: string;
  match_result_id: string;
  semester: string;
  reviewer_id: string;
  reviewee_id: string;
  sleep_score: number;
  clean_score: number;
  noise_score: number;
  active_score: number;
  temp_score: number;
  comment: string | null;
  created_at: string;
  updated_at: string;
}

export interface UserFeedbackRow {
  id: string;
  user_id: string | null;
  category: FeedbackCategory;
  title: string;
  content: string;
  status: FeedbackStatus;
  admin_reply: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
  updated_at: string;
}
