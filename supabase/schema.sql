-- ============================================================================
-- Roommate Matcher (동서대학교 @dsu.ac.kr 기숙사 AI 룸메이트 매칭 서비스)
-- Supabase PostgreSQL Schema, Constraints, Triggers, RLS & Seed Data
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ----------------------------------------------------------------------------
-- 1. ENUM 타입 정의
-- ----------------------------------------------------------------------------
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
    CREATE TYPE public.user_role AS ENUM ('STUDENT', 'ADMIN');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'gender_type') THEN
    CREATE TYPE public.gender_type AS ENUM ('MALE', 'FEMALE');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'matching_status_type') THEN
    CREATE TYPE public.matching_status_type AS ENUM (
      'SURVEY_PENDING',
      'MATCHING_READY',
      'REQUEST_PENDING',
      'MATCHED'
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'trait_category') THEN
    CREATE TYPE public.trait_category AS ENUM ('sleep', 'clean', 'noise', 'active', 'temp');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'match_request_status') THEN
    CREATE TYPE public.match_request_status AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED', 'CANCELED');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'match_type_enum') THEN
    CREATE TYPE public.match_type_enum AS ENUM ('STUDENT_REQUEST', 'ADMIN_BATCH');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'feedback_category') THEN
    CREATE TYPE public.feedback_category AS ENUM ('BUG', 'MATCHING', 'UX', 'OTHER');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'feedback_status') THEN
    CREATE TYPE public.feedback_status AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED');
  END IF;
END
$$;

-- ----------------------------------------------------------------------------
-- 2. 공통 트리거 함수 (updated_at 자동 갱신)
-- ----------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.handle_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$;

-- ----------------------------------------------------------------------------
-- 3. 핵심 9개 테이블 생성
-- ----------------------------------------------------------------------------

-- 3-1. users (학생 및 기숙사 관리자 계정)
CREATE TABLE IF NOT EXISTS public.users (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text NOT NULL UNIQUE,
  name text NOT NULL,
  student_id text UNIQUE,
  department text,
  gender public.gender_type,
  is_smoker boolean NOT NULL DEFAULT false,
  role public.user_role NOT NULL DEFAULT 'STUDENT',
  matching_status public.matching_status_type NOT NULL DEFAULT 'SURVEY_PENDING',
  email_verified boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- 학생은 반드시 동서대학교 웹메일(@dsu.ac.kr) 사용 및 성별(하드 필터) 필수
  CONSTRAINT users_student_dsu_email_chk
    CHECK (role <> 'STUDENT' OR email ~* '^[^@\s]+@dsu\.ac\.kr$'),
  CONSTRAINT users_student_gender_chk
    CHECK (role <> 'STUDENT' OR gender IS NOT NULL)
);

CREATE INDEX IF NOT EXISTS idx_users_role ON public.users (role);
CREATE INDEX IF NOT EXISTS idx_users_hard_filter ON public.users (gender, is_smoker, matching_status)
  WHERE role = 'STUDENT' AND is_active = true;

-- 3-2. survey_questions (5대 성향 영역 설문 문항)
CREATE TABLE IF NOT EXISTS public.survey_questions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  category public.trait_category NOT NULL,
  sub_metric text NOT NULL,
  question_text text NOT NULL,
  description text,
  options jsonb NOT NULL,
  display_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_survey_questions_active_order
  ON public.survey_questions (is_active, display_order);

-- 3-3. survey_responses (학생별·학기별 설문 응답)
CREATE TABLE IF NOT EXISTS public.survey_responses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  question_id uuid NOT NULL REFERENCES public.survey_questions(id) ON DELETE CASCADE,
  semester text NOT NULL,
  selected_value integer NOT NULL,
  score numeric(5,2) NOT NULL CHECK (score >= 0 AND score <= 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT survey_responses_unique UNIQUE (user_id, question_id, semester)
);

CREATE INDEX IF NOT EXISTS idx_survey_responses_user_semester
  ON public.survey_responses (user_id, semester);

-- 3-4. user_weights (5대 영역 가중치 - 단위 %, 합계 반드시 100%)
CREATE TABLE IF NOT EXISTS public.user_weights (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES public.users(id) ON DELETE CASCADE,
  sleep_weight integer NOT NULL DEFAULT 20 CHECK (sleep_weight BETWEEN 0 AND 100),
  clean_weight integer NOT NULL DEFAULT 20 CHECK (clean_weight BETWEEN 0 AND 100),
  noise_weight integer NOT NULL DEFAULT 20 CHECK (noise_weight BETWEEN 0 AND 100),
  active_weight integer NOT NULL DEFAULT 20 CHECK (active_weight BETWEEN 0 AND 100),
  temp_weight integer NOT NULL DEFAULT 20 CHECK (temp_weight BETWEEN 0 AND 100),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_weights_sum_100_chk
    CHECK (sleep_weight + clean_weight + noise_weight + active_weight + temp_weight = 100)
);

-- 3-5. user_profiles (학기별 5대 성향 점수 - 원점수 70% + 직전 학기 리뷰 30% 보정 포함)
CREATE TABLE IF NOT EXISTS public.user_profiles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  semester text NOT NULL,
  raw_sleep numeric(5,2) NOT NULL CHECK (raw_sleep BETWEEN 0 AND 100),
  raw_clean numeric(5,2) NOT NULL CHECK (raw_clean BETWEEN 0 AND 100),
  raw_noise numeric(5,2) NOT NULL CHECK (raw_noise BETWEEN 0 AND 100),
  raw_active numeric(5,2) NOT NULL CHECK (raw_active BETWEEN 0 AND 100),
  raw_temp numeric(5,2) NOT NULL CHECK (raw_temp BETWEEN 0 AND 100),
  final_sleep numeric(5,2) NOT NULL CHECK (final_sleep BETWEEN 0 AND 100),
  final_clean numeric(5,2) NOT NULL CHECK (final_clean BETWEEN 0 AND 100),
  final_noise numeric(5,2) NOT NULL CHECK (final_noise BETWEEN 0 AND 100),
  final_active numeric(5,2) NOT NULL CHECK (final_active BETWEEN 0 AND 100),
  final_temp numeric(5,2) NOT NULL CHECK (final_temp BETWEEN 0 AND 100),
  review_applied boolean NOT NULL DEFAULT false,
  source_review_semester text,
  bio text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT user_profiles_user_semester_unique UNIQUE (user_id, semester)
);

CREATE INDEX IF NOT EXISTS idx_user_profiles_semester ON public.user_profiles (semester);

-- 3-6. match_requests (학생 간 룸메이트 매칭 요청)
CREATE TABLE IF NOT EXISTS public.match_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  semester text NOT NULL,
  sender_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  receiver_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  compatibility_score numeric(5,2) CHECK (compatibility_score BETWEEN 0 AND 100),
  status public.match_request_status NOT NULL DEFAULT 'PENDING',
  message text,
  responded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT match_requests_not_self_chk CHECK (sender_id <> receiver_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_match_requests_unique_pending
  ON public.match_requests (semester, sender_id, receiver_id)
  WHERE status = 'PENDING';
CREATE INDEX IF NOT EXISTS idx_match_requests_sender ON public.match_requests (sender_id, semester, status);
CREATE INDEX IF NOT EXISTS idx_match_requests_receiver ON public.match_requests (receiver_id, semester, status);

-- 3-7. match_results (확정된 매칭 결과 - 한 학기에 1인당 1건만 허용)
CREATE TABLE IF NOT EXISTS public.match_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  semester text NOT NULL,
  user_a_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  user_b_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  match_type public.match_type_enum NOT NULL DEFAULT 'STUDENT_REQUEST',
  compatibility_score numeric(5,2) CHECK (compatibility_score BETWEEN 0 AND 100),
  room_number text,
  matched_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT match_results_ordered_pair_chk CHECK (user_a_id < user_b_id),
  CONSTRAINT match_results_unique_pair_semester UNIQUE (semester, user_a_id, user_b_id)
);

CREATE INDEX IF NOT EXISTS idx_match_results_semester_a ON public.match_results (semester, user_a_id);
CREATE INDEX IF NOT EXISTS idx_match_results_semester_b ON public.match_results (semester, user_b_id);

-- 3-8. roommate_reviews (직전 학기 룸메이트 5대 영역 정량 평점 + 텍스트 리뷰)
CREATE TABLE IF NOT EXISTS public.roommate_reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  match_result_id uuid NOT NULL REFERENCES public.match_results(id) ON DELETE CASCADE,
  semester text NOT NULL,
  reviewer_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  reviewee_id uuid NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  sleep_score numeric(5,2) NOT NULL CHECK (sleep_score BETWEEN 0 AND 100),
  clean_score numeric(5,2) NOT NULL CHECK (clean_score BETWEEN 0 AND 100),
  noise_score numeric(5,2) NOT NULL CHECK (noise_score BETWEEN 0 AND 100),
  active_score numeric(5,2) NOT NULL CHECK (active_score BETWEEN 0 AND 100),
  temp_score numeric(5,2) NOT NULL CHECK (temp_score BETWEEN 0 AND 100),
  comment text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT roommate_reviews_not_self_chk CHECK (reviewer_id <> reviewee_id),
  CONSTRAINT roommate_reviews_unique UNIQUE (semester, reviewer_id, reviewee_id)
);

CREATE INDEX IF NOT EXISTS idx_roommate_reviews_reviewee_semester
  ON public.roommate_reviews (reviewee_id, semester);

-- 3-9. user_feedbacks (오류 제보 및 서비스 피드백)
CREATE TABLE IF NOT EXISTS public.user_feedbacks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES public.users(id) ON DELETE SET NULL,
  category public.feedback_category NOT NULL DEFAULT 'BUG',
  title text NOT NULL,
  content text NOT NULL,
  status public.feedback_status NOT NULL DEFAULT 'OPEN',
  admin_reply text,
  resolved_by uuid REFERENCES public.users(id) ON DELETE SET NULL,
  resolved_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_feedbacks_status ON public.user_feedbacks (status, created_at DESC);

-- ----------------------------------------------------------------------------
-- 4. 도메인 무결성 트리거
-- ----------------------------------------------------------------------------

-- 4-1. updated_at 트리거 일괄 연결
DO $$
DECLARE
  tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'users',
    'survey_questions',
    'survey_responses',
    'user_weights',
    'user_profiles',
    'match_requests',
    'match_results',
    'roommate_reviews',
    'user_feedbacks'
  ]
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS trg_%I_updated_at ON public.%I;', tbl, tbl);
    EXECUTE format(
      'CREATE TRIGGER trg_%I_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();',
      tbl, tbl
    );
  END LOOP;
END
$$;

-- 4-2. 확정 매칭 1학기 1인당 1건 강제 트리거
CREATE OR REPLACE FUNCTION public.enforce_single_match_per_semester()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF EXISTS (
    SELECT 1
    FROM public.match_results mr
    WHERE mr.semester = NEW.semester
      AND mr.id <> COALESCE(NEW.id, '00000000-0000-0000-0000-000000000000'::uuid)
      AND (
        mr.user_a_id IN (NEW.user_a_id, NEW.user_b_id)
        OR mr.user_b_id IN (NEW.user_a_id, NEW.user_b_id)
      )
  ) THEN
    RAISE EXCEPTION '한 학기에 1인당 1건의 확정 매칭만 허용됩니다.';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_single_match_per_semester ON public.match_results;
CREATE TRIGGER trg_enforce_single_match_per_semester
  BEFORE INSERT OR UPDATE ON public.match_results
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_single_match_per_semester();

-- 4-3. Supabase Auth 가입/이메일 인증 시 public.users 동기화
CREATE OR REPLACE FUNCTION public.handle_auth_user_sync()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_role public.user_role;
  v_gender public.gender_type;
  v_is_smoker boolean;
BEGIN
  v_role := COALESCE((NEW.raw_user_meta_data ->> 'role')::public.user_role, 'STUDENT');
  v_gender := NULLIF(NEW.raw_user_meta_data ->> 'gender', '')::public.gender_type;
  v_is_smoker := COALESCE((NEW.raw_user_meta_data ->> 'is_smoker')::boolean, false);

  INSERT INTO public.users (
    id,
    email,
    name,
    student_id,
    department,
    gender,
    is_smoker,
    role,
    email_verified
  )
  VALUES (
    NEW.id,
    lower(NEW.email),
    COALESCE(NULLIF(NEW.raw_user_meta_data ->> 'name', ''), split_part(NEW.email, '@', 1)),
    NULLIF(NEW.raw_user_meta_data ->> 'student_id', ''),
    NULLIF(NEW.raw_user_meta_data ->> 'department', ''),
    v_gender,
    v_is_smoker,
    v_role,
    NEW.email_confirmed_at IS NOT NULL
  )
  ON CONFLICT (id) DO UPDATE
  SET
    email = EXCLUDED.email,
    email_verified = (NEW.email_confirmed_at IS NOT NULL),
    updated_at = now();

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION public.handle_auth_user_sync();

DROP TRIGGER IF EXISTS on_auth_user_email_confirmed ON auth.users;
CREATE TRIGGER on_auth_user_email_confirmed
  AFTER UPDATE OF email_confirmed_at ON auth.users
  FOR EACH ROW
  WHEN (OLD.email_confirmed_at IS DISTINCT FROM NEW.email_confirmed_at)
  EXECUTE FUNCTION public.handle_auth_user_sync();

-- ----------------------------------------------------------------------------
-- 5. 스키마/테이블 권한 부여 및 RLS (Row Level Security) 정책
-- ----------------------------------------------------------------------------

GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
GRANT ALL ON ALL TABLES IN SCHEMA public TO service_role;
GRANT ALL ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT ALL ON ALL ROUTINES IN SCHEMA public TO service_role;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO authenticated;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1
    FROM public.users
    WHERE id = auth.uid()
      AND role = 'ADMIN'
      AND is_active = true
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, service_role;

ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.survey_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.survey_responses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_weights ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.match_results ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.roommate_reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_feedbacks ENABLE ROW LEVEL SECURITY;

-- users 정책
DROP POLICY IF EXISTS "users_select_authenticated" ON public.users;
CREATE POLICY "users_select_authenticated" ON public.users
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_admin() OR (role = 'STUDENT' AND is_active = true));

DROP POLICY IF EXISTS "users_update_own_or_admin" ON public.users;
CREATE POLICY "users_update_own_or_admin" ON public.users
  FOR UPDATE TO authenticated
  USING (id = auth.uid() OR public.is_admin())
  WITH CHECK (id = auth.uid() OR public.is_admin());

-- survey_questions 정책
DROP POLICY IF EXISTS "survey_questions_select_all" ON public.survey_questions;
CREATE POLICY "survey_questions_select_all" ON public.survey_questions
  FOR SELECT TO authenticated
  USING (is_active = true OR public.is_admin());

DROP POLICY IF EXISTS "survey_questions_admin_manage" ON public.survey_questions;
CREATE POLICY "survey_questions_admin_manage" ON public.survey_questions
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- survey_responses 정책
DROP POLICY IF EXISTS "survey_responses_own_or_admin" ON public.survey_responses;
CREATE POLICY "survey_responses_own_or_admin" ON public.survey_responses
  FOR ALL TO authenticated
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

-- user_weights 정책
DROP POLICY IF EXISTS "user_weights_own_or_admin" ON public.user_weights;
CREATE POLICY "user_weights_own_or_admin" ON public.user_weights
  FOR ALL TO authenticated
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

-- user_profiles 정책 (추천/비교 조회 허용, 수정은 본인 또는 관리자)
DROP POLICY IF EXISTS "user_profiles_select_authenticated" ON public.user_profiles;
CREATE POLICY "user_profiles_select_authenticated" ON public.user_profiles
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "user_profiles_write_own_or_admin" ON public.user_profiles;
CREATE POLICY "user_profiles_write_own_or_admin" ON public.user_profiles
  FOR ALL TO authenticated
  USING (user_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_id = auth.uid() OR public.is_admin());

-- match_requests 정책 (송신자·수신자·관리자 조회, 송신자 생성, 관련 당사자 상태 갱신)
DROP POLICY IF EXISTS "match_requests_select_participant" ON public.match_requests;
CREATE POLICY "match_requests_select_participant" ON public.match_requests
  FOR SELECT TO authenticated
  USING (sender_id = auth.uid() OR receiver_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "match_requests_insert_sender" ON public.match_requests;
CREATE POLICY "match_requests_insert_sender" ON public.match_requests
  FOR INSERT TO authenticated
  WITH CHECK (sender_id = auth.uid());

DROP POLICY IF EXISTS "match_requests_update_participant" ON public.match_requests;
CREATE POLICY "match_requests_update_participant" ON public.match_requests
  FOR UPDATE TO authenticated
  USING (sender_id = auth.uid() OR receiver_id = auth.uid() OR public.is_admin())
  WITH CHECK (sender_id = auth.uid() OR receiver_id = auth.uid() OR public.is_admin());

-- match_results 정책
DROP POLICY IF EXISTS "match_results_select_participant_or_admin" ON public.match_results;
CREATE POLICY "match_results_select_participant_or_admin" ON public.match_results
  FOR SELECT TO authenticated
  USING (user_a_id = auth.uid() OR user_b_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "match_results_write_participant_or_admin" ON public.match_results;
CREATE POLICY "match_results_write_participant_or_admin" ON public.match_results
  FOR ALL TO authenticated
  USING (user_a_id = auth.uid() OR user_b_id = auth.uid() OR public.is_admin())
  WITH CHECK (user_a_id = auth.uid() OR user_b_id = auth.uid() OR public.is_admin());

-- roommate_reviews 정책 (상세 비교 화면 참고용 조회 허용, 작성/수정은 작성자 또는 관리자)
DROP POLICY IF EXISTS "roommate_reviews_select_authenticated" ON public.roommate_reviews;
CREATE POLICY "roommate_reviews_select_authenticated" ON public.roommate_reviews
  FOR SELECT TO authenticated
  USING (true);

DROP POLICY IF EXISTS "roommate_reviews_write_reviewer_or_admin" ON public.roommate_reviews;
CREATE POLICY "roommate_reviews_write_reviewer_or_admin" ON public.roommate_reviews
  FOR ALL TO authenticated
  USING (reviewer_id = auth.uid() OR public.is_admin())
  WITH CHECK (reviewer_id = auth.uid() OR public.is_admin());

-- user_feedbacks 정책
DROP POLICY IF EXISTS "user_feedbacks_select_own_or_admin" ON public.user_feedbacks;
CREATE POLICY "user_feedbacks_select_own_or_admin" ON public.user_feedbacks
  FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "user_feedbacks_insert_own" ON public.user_feedbacks;
CREATE POLICY "user_feedbacks_insert_own" ON public.user_feedbacks
  FOR INSERT TO authenticated
  WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "user_feedbacks_update_admin" ON public.user_feedbacks;
CREATE POLICY "user_feedbacks_update_admin" ON public.user_feedbacks
  FOR UPDATE TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- ----------------------------------------------------------------------------
-- 6. 기본 설문 문항 시드 데이터 (5대 성향 영역 1:1 매핑)
--    ※ 소음(noise)은 소음 민감도 + 실내 통화 빈도 평균으로 산출
-- ----------------------------------------------------------------------------
INSERT INTO public.survey_questions (code, category, sub_metric, question_text, description, options, display_order)
VALUES
  (
    'SLEEP_TIME',
    'sleep',
    'bedtime',
    '평소 취침 시간대는 언제인가요?',
    '기숙사 소등 및 취침 리듬 매칭에 반영됩니다.',
    '[
      {"value": 1, "label": "22시 이전 (아주 이른 취침)", "score": 0},
      {"value": 2, "label": "22시 ~ 23시 30분", "score": 25},
      {"value": 3, "label": "23시 30분 ~ 01시", "score": 50},
      {"value": 4, "label": "01시 ~ 02시 30분", "score": 75},
      {"value": 5, "label": "02시 30분 이후 (새벽형)", "score": 100}
    ]'::jsonb,
    1
  ),
  (
    'CLEAN_CYCLE',
    'clean',
    'cleaning_frequency',
    '방 정리 및 청소 주기는 어느 정도인가요?',
    '바닥 청소, 쓰레기 정리, 공용 공간 정돈 기준입니다.',
    '[
      {"value": 1, "label": "매일 틈틈이 정리", "score": 100},
      {"value": 2, "label": "주 3~4회 청소", "score": 75},
      {"value": 3, "label": "주 1~2회 정기 청소", "score": 50},
      {"value": 4, "label": "2주에 1회 정도", "score": 25},
      {"value": 5, "label": "필요할 때 몰아서 정리", "score": 0}
    ]'::jsonb,
    2
  ),
  (
    'NOISE_SENSITIVITY',
    'noise',
    'noise_sensitivity',
    '실내 생활 소음(키보드, 알람, 영상 소리 등)에 얼마나 민감한가요?',
    '소음(noise) 영역은 소음 민감도와 실내 통화 빈도의 평균으로 계산됩니다.',
    '[
      {"value": 1, "label": "매우 민감 (항상 정숙 선호)", "score": 100},
      {"value": 2, "label": "민감한 편 (이어폰 필수 선호)", "score": 75},
      {"value": 3, "label": "보통 (수면 시간만 조용하면 됨)", "score": 50},
      {"value": 4, "label": "둔감한 편 (생활 소음 무관)", "score": 25},
      {"value": 5, "label": "거의 신경 쓰지 않음", "score": 0}
    ]'::jsonb,
    3
  ),
  (
    'NOISE_CALL_FREQ',
    'noise',
    'indoor_call_freq',
    '기숙사 방 안에서 음성/화상 통화하는 빈도는 어느 정도인가요?',
    '소음(noise) 영역은 소음 민감도와 실내 통화 빈도의 평균으로 계산됩니다.',
    '[
      {"value": 1, "label": "실내 통화 거의 안 함 (항상 밖에서 통화)", "score": 100},
      {"value": 2, "label": "주 1~2회 짧은 통화만", "score": 75},
      {"value": 3, "label": "보통 (상대방 배려하며 가끔 통화)", "score": 50},
      {"value": 4, "label": "자주 통화하는 편 (하루 1회 이상)", "score": 25},
      {"value": 5, "label": "실내에서 길게 자주 통화함", "score": 0}
    ]'::jsonb,
    4
  ),
  (
    'ACTIVE_TIME',
    'active',
    'return_activity_time',
    '평소 기숙사 귀가 및 실내 주요 활동 시간대는 언제인가요?',
    '방에서 머무르는 시간대와 귀가 패턴 매칭에 반영됩니다.',
    '[
      {"value": 1, "label": "오전~오후 중심 (18시 이전 귀가)", "score": 0},
      {"value": 2, "label": "저녁 초반 (18시 ~ 20시 귀가)", "score": 25},
      {"value": 3, "label": "저녁 후반 (20시 ~ 22시 귀가)", "score": 50},
      {"value": 4, "label": "밤 시간대 (22시 ~ 24시 귀가)", "score": 75},
      {"value": 5, "label": "심야 활동형 (24시 이후 귀가/활동)", "score": 100}
    ]'::jsonb,
    5
  ),
  (
    'TEMP_PREFERENCE',
    'temp',
    'hvac_preference',
    '실내 냉난방 온도 선호도는 어떤 편인가요?',
    '여름철 에어컨 및 겨울철 난방 온도 선호도 기준입니다.',
    '[
      {"value": 1, "label": "시원한 편 선호 (더위를 많이 탐)", "score": 0},
      {"value": 2, "label": "약간 선선한 온도 선호", "score": 25},
      {"value": 3, "label": "적정 표준 온도 선호 (22~24도)", "score": 50},
      {"value": 4, "label": "약간 따뜻한 온도 선호", "score": 75},
      {"value": 5, "label": "따뜻한 편 선호 (추위를 많이 탐)", "score": 100}
    ]'::jsonb,
    6
  )
ON CONFLICT (code) DO NOTHING;
