import type { FeedbackCategory, FeedbackStatus, GenderType, MatchingStatus, TraitWeights } from "@/types/domain";

export interface DemoStudentSpec {
  key:
    | "student1"
    | "student2"
    | "student3"
    | "student4"
    | "student5"
    | "student6"
    | "student7"
    | "student8";
  email: string;
  name: string;
  student_id: string;
  department: string;
  gender: GenderType;
  is_smoker: boolean;
  matching_status: MatchingStatus;
  bio: string;
  answers: Record<string, number>;
  weights: TraitWeights;
}

export const DEMO_STUDENTS_SPEC: DemoStudentSpec[] = [
  {
    key: "student1",
    email: "student1@dsu.ac.kr",
    name: "김민준",
    student_id: "20241001",
    department: "소프트웨어학과",
    gender: "MALE",
    is_smoker: false,
    matching_status: "MATCHING_READY",
    bio: "평일엔 자정 전후로 자고 이어폰 사용을 지킵니다. 깔끔하고 조용한 기숙사 생활을 선호해요.",
    answers: {
      SLEEP_TIME: 3,
      CLEAN_CYCLE: 2,
      NOISE_SENSITIVITY: 2,
      NOISE_CALL_FREQ: 2,
      ACTIVE_TIME: 3,
      TEMP_PREFERENCE: 3,
    },
    weights: {
      sleep_weight: 25,
      clean_weight: 25,
      noise_weight: 25,
      active_weight: 15,
      temp_weight: 10,
    },
  },
  {
    key: "student2",
    email: "student2@dsu.ac.kr",
    name: "이서준",
    student_id: "20241002",
    department: "컴퓨터공학과",
    gender: "MALE",
    is_smoker: false,
    matching_status: "MATCHING_READY",
    bio: "규칙적인 생활 패턴을 좋아하고 통화는 항상 밖에서 합니다. 서로 배려하며 지낼 분 찾아요!",
    answers: {
      SLEEP_TIME: 3,
      CLEAN_CYCLE: 2,
      NOISE_SENSITIVITY: 2,
      NOISE_CALL_FREQ: 2,
      ACTIVE_TIME: 3,
      TEMP_PREFERENCE: 2,
    },
    weights: {
      sleep_weight: 20,
      clean_weight: 30,
      noise_weight: 25,
      active_weight: 15,
      temp_weight: 10,
    },
  },
  {
    key: "student3",
    email: "student3@dsu.ac.kr",
    name: "박도윤",
    student_id: "20251003",
    department: "AI공학부",
    gender: "MALE",
    is_smoker: false,
    matching_status: "REQUEST_PENDING",
    bio: "과제 때문에 1시쯤 자는 편이지만 소등과 정숙은 꼭 지킵니다. 편하게 지낼 룸메 구해요.",
    answers: {
      SLEEP_TIME: 4,
      CLEAN_CYCLE: 2,
      NOISE_SENSITIVITY: 2,
      NOISE_CALL_FREQ: 3,
      ACTIVE_TIME: 4,
      TEMP_PREFERENCE: 2,
    },
    weights: {
      sleep_weight: 30,
      clean_weight: 20,
      noise_weight: 20,
      active_weight: 20,
      temp_weight: 10,
    },
  },
  {
    key: "student4",
    email: "student4@dsu.ac.kr",
    name: "최지호",
    student_id: "20251004",
    department: "시각디자인학과",
    gender: "MALE",
    is_smoker: false,
    matching_status: "MATCHING_READY",
    bio: "야간 작업이 종종 있는 편이고 따뜻한 실내 온도를 좋아합니다. 자유롭고 쿨한 분위기 환영!",
    answers: {
      SLEEP_TIME: 4,
      CLEAN_CYCLE: 3,
      NOISE_SENSITIVITY: 3,
      NOISE_CALL_FREQ: 3,
      ACTIVE_TIME: 4,
      TEMP_PREFERENCE: 4,
    },
    weights: {
      sleep_weight: 20,
      clean_weight: 15,
      noise_weight: 20,
      active_weight: 25,
      temp_weight: 20,
    },
  },
  {
    key: "student5",
    email: "student5@dsu.ac.kr",
    name: "정수빈",
    student_id: "20241005",
    department: "간호학과",
    gender: "FEMALE",
    is_smoker: false,
    matching_status: "MATCHING_READY",
    bio: "아침 실습이 많아 일찍 자고 깔끔하게 정리하는 편입니다. 정숙한 환경을 선호해요.",
    answers: {
      SLEEP_TIME: 2,
      CLEAN_CYCLE: 1,
      NOISE_SENSITIVITY: 1,
      NOISE_CALL_FREQ: 1,
      ACTIVE_TIME: 2,
      TEMP_PREFERENCE: 3,
    },
    weights: {
      sleep_weight: 30,
      clean_weight: 25,
      noise_weight: 25,
      active_weight: 10,
      temp_weight: 10,
    },
  },
  {
    key: "student6",
    email: "student6@dsu.ac.kr",
    name: "한지민",
    student_id: "20251006",
    department: "경영학과",
    gender: "FEMALE",
    is_smoker: false,
    matching_status: "MATCHING_READY",
    bio: "주 3~4회 청소하고 23시쯤 취침합니다. 서로 생활 리듬 존중하면서 편하게 지내고 싶어요.",
    answers: {
      SLEEP_TIME: 2,
      CLEAN_CYCLE: 2,
      NOISE_SENSITIVITY: 2,
      NOISE_CALL_FREQ: 2,
      ACTIVE_TIME: 2,
      TEMP_PREFERENCE: 4,
    },
    weights: {
      sleep_weight: 25,
      clean_weight: 25,
      noise_weight: 20,
      active_weight: 15,
      temp_weight: 15,
    },
  },
  {
    key: "student7",
    email: "student7@dsu.ac.kr",
    name: "오현우",
    student_id: "20231007",
    department: "기계공학과",
    gender: "MALE",
    is_smoker: true,
    matching_status: "MATCHING_READY",
    bio: "지정 흡연구역만 이용하며 방 안 청결은 철저히 관리합니다. 새벽 1시 전후로 잡니다.",
    answers: {
      SLEEP_TIME: 4,
      CLEAN_CYCLE: 2,
      NOISE_SENSITIVITY: 3,
      NOISE_CALL_FREQ: 3,
      ACTIVE_TIME: 4,
      TEMP_PREFERENCE: 2,
    },
    weights: {
      sleep_weight: 25,
      clean_weight: 20,
      noise_weight: 15,
      active_weight: 20,
      temp_weight: 20,
    },
  },
  {
    key: "student8",
    email: "student8@dsu.ac.kr",
    name: "강태양",
    student_id: "20241008",
    department: "건축학과",
    gender: "MALE",
    is_smoker: true,
    matching_status: "MATCHING_READY",
    bio: "설계 스튜디오 일정으로 늦게 귀가할 때가 있지만 조용히 들어옵니다. 시원한 방 선호해요.",
    answers: {
      SLEEP_TIME: 5,
      CLEAN_CYCLE: 3,
      NOISE_SENSITIVITY: 4,
      NOISE_CALL_FREQ: 3,
      ACTIVE_TIME: 5,
      TEMP_PREFERENCE: 1,
    },
    weights: {
      sleep_weight: 20,
      clean_weight: 15,
      noise_weight: 15,
      active_weight: 30,
      temp_weight: 20,
    },
  },
];

export const DEMO_STUDENT2_PREV_REVIEWS = [
  {
    reviewerKey: "student4" as const,
    sleep_score: 60,
    clean_score: 80,
    noise_score: 80,
    active_score: 60,
    temp_score: 60,
    comment:
      "청소도 제때 잘 하고 밤에 이어폰을 꼭 써서 정말 편하게 지냈습니다. 다음 학기에도 추천하는 룸메이트예요!",
  },
  {
    reviewerKey: "student7" as const,
    sleep_score: 60,
    clean_score: 80,
    noise_score: 100,
    active_score: 40,
    temp_score: 40,
    comment:
      "통화는 항상 복도에서 해주고 실내 정숙 매너가 매우 좋았습니다. 취침 시간도 규칙적이라 함께 생활하기 좋았어요.",
  },
];

export const DEMO_FEEDBACK_SAMPLES: Array<{
  userKey: "student1" | "student5";
  category: FeedbackCategory;
  title: string;
  content: string;
  status: FeedbackStatus;
  admin_reply: string | null;
}> = [
  {
    userKey: "student1",
    category: "BUG",
    title: "모바일 화면에서 레이더 차트 라벨 간격 확인 요청",
    content:
      "아이폰 SE 크기 화면에서 5대 성향 레이더 차트를 볼 때 냉난방/활동시간 텍스트가 살짝 좁아 보입니다. 여백을 조금만 늘려주시면 더 보기 좋을 것 같습니다.",
    status: "OPEN",
    admin_reply: null,
  },
  {
    userKey: "student5",
    category: "MATCHING",
    title: "가중치 수정 후 AI 추천 순위 즉시 반영 여부 문의",
    content:
      "설문/가중치 수정 페이지에서 수면 가중치를 30%로 높여 저장했는데, 대시보드의 AI TOP 3 추천 순위가 바로 재계산되는지 궁금합니다.",
    status: "IN_PROGRESS",
    admin_reply:
      "문의 감사합니다! 가중치 저장 즉시 대시보드의 AI 적합도와 TOP 3 순위가 실시간으로 재계산됩니다.",
  },
];
