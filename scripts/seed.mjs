import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) {
    throw new Error(".env.local 파일을 찾을 수 없습니다.");
  }

  const raw = fs.readFileSync(envPath, "utf-8");
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eqIdx = trimmed.indexOf("=");
    if (eqIdx === -1) continue;
    const key = trimmed.slice(0, eqIdx).trim();
    let value = trimmed.slice(eqIdx + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function getPreviousSemester(semester) {
  const match = /^(\d{4})-([12])$/.exec(semester.trim());
  if (!match) return "2026-2";
  const year = Number(match[1]);
  const term = Number(match[2]);
  return term === 1 ? `${year - 1}-2` : `${year}-1`;
}

function round2(v) {
  return Math.round(v * 100) / 100;
}

function calculateCompatibility(myScores, targetScores, weights) {
  const traits = [
    ["sleep", "sleep_weight"],
    ["clean", "clean_weight"],
    ["noise", "noise_weight"],
    ["active", "active_weight"],
    ["temp", "temp_weight"],
  ];
  let total = 0;
  for (const [key, wKey] of traits) {
    const diff = Math.abs(myScores[key] - targetScores[key]);
    const sim = Math.max(0, 100 - diff);
    total += (sim * weights[wKey]) / 100;
  }
  return Math.round(total * 10) / 10;
}

async function main() {
  loadEnvLocal();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const currentSemester = process.env.NEXT_PUBLIC_CURRENT_SEMESTER || "2027-1";
  const previousSemester = getPreviousSemester(currentSemester);

  if (!supabaseUrl || !serviceRoleKey) {
    throw new Error(
      ".env.local에 NEXT_PUBLIC_SUPABASE_URL과 SUPABASE_SERVICE_ROLE_KEY가 필요합니다."
    );
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  console.log(
    `[SEED] 대상 학기: ${currentSemester} (직전 학기: ${previousSemester})`
  );

  // 1. 설문 문항 로드
  const { data: questions, error: qError } = await supabase
    .from("survey_questions")
    .select("*")
    .eq("is_active", true)
    .order("display_order", { ascending: true });

  if (qError) {
    throw new Error(
      `survey_questions 조회 오류: ${qError.message} (code: ${qError.code ?? "unknown"})`
    );
  }
  if (!questions || questions.length === 0) {
    throw new Error(
      "survey_questions 테이블에 활성 문항이 없습니다. 먼저 supabase/schema.sql을 실행해 주세요."
    );
  }

  const questionByCode = new Map(questions.map((q) => [q.code, q]));
  const requiredCodes = [
    "SLEEP_TIME",
    "CLEAN_CYCLE",
    "NOISE_SENSITIVITY",
    "NOISE_CALL_FREQ",
    "ACTIVE_TIME",
    "TEMP_PREFERENCE",
  ];
  for (const code of requiredCodes) {
    if (!questionByCode.has(code)) {
      throw new Error(`필수 설문 문항(${code})이 DB에 존재하지 않습니다.`);
    }
  }

  // 2. 기존 Auth 사용자 조회
  const { data: listedUsers, error: listErr } =
    await supabase.auth.admin.listUsers({ page: 1, perPage: 200 });
  if (listErr) {
    throw new Error(`Auth 사용자 조회 실패: ${listErr.message}`);
  }
  const authByEmail = new Map(
    (listedUsers?.users ?? []).map((u) => [u.email?.toLowerCase(), u])
  );

  async function ensureUser(spec) {
    const email = spec.email.toLowerCase();
    const metadata = {
      name: spec.name,
      student_id: spec.student_id ?? null,
      department: spec.department ?? null,
      gender: spec.gender ?? null,
      is_smoker: spec.is_smoker ?? false,
      role: spec.role,
    };

    let authUser = authByEmail.get(email);
    if (!authUser) {
      const { data, error } = await supabase.auth.admin.createUser({
        email,
        password: spec.password,
        email_confirm: true,
        user_metadata: metadata,
      });
      if (error || !data.user) {
        throw new Error(`Auth 계정 생성 실패(${email}): ${error?.message}`);
      }
      authUser = data.user;
    } else {
      const { data, error } = await supabase.auth.admin.updateUserById(
        authUser.id,
        {
          password: spec.password,
          email_confirm: true,
          user_metadata: metadata,
        }
      );
      if (error || !data.user) {
        throw new Error(`Auth 계정 갱신 실패(${email}): ${error?.message}`);
      }
      authUser = data.user;
    }

    const { error: upsertErr } = await supabase.from("users").upsert(
      {
        id: authUser.id,
        email,
        name: spec.name,
        student_id: spec.student_id ?? null,
        department: spec.department ?? null,
        gender: spec.gender ?? null,
        is_smoker: spec.is_smoker ?? false,
        role: spec.role,
        matching_status: spec.matching_status,
        email_verified: true,
        is_active: true,
      },
      { onConflict: "id" }
    );

    if (upsertErr) {
      throw new Error(`public.users 저장 실패(${email}): ${upsertErr.message}`);
    }

    return authUser.id;
  }

  // 3. 관리자 계정 1개 생성
  const adminId = await ensureUser({
    email: "admin@dsu.ac.kr",
    password: "Admin1234!",
    name: "기숙사 행정실 관리자",
    role: "ADMIN",
    matching_status: "SURVEY_PENDING",
    is_smoker: false,
  });
  console.log(`[SEED] 관리자 준비 완료: admin@dsu.ac.kr (${adminId})`);

  // 4. 테스트 학생 8명 정의
  const studentsSpec = [
    {
      key: "student1",
      email: "student1@dsu.ac.kr",
      password: "Test1234!",
      name: "김민준",
      student_id: "20241001",
      department: "소프트웨어학과",
      gender: "MALE",
      is_smoker: false,
      matching_status: "MATCHING_READY",
      bio: "평일엔 자정 전후로 자고 이어폰 사용을 지킵니다. 깔끔하고 조용한 기숙사 생활을 선호해요.",
      answers: {
        SLEEP_TIME: 3, // 50
        CLEAN_CYCLE: 2, // 75
        NOISE_SENSITIVITY: 2, // 75
        NOISE_CALL_FREQ: 2, // 75 -> noise 75
        ACTIVE_TIME: 3, // 50
        TEMP_PREFERENCE: 3, // 50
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
      password: "Test1234!",
      name: "이서준",
      student_id: "20241002",
      department: "컴퓨터공학과",
      gender: "MALE",
      is_smoker: false,
      matching_status: "MATCHING_READY",
      bio: "규칙적인 생활 패턴을 좋아하고 통화는 항상 밖에서 합니다. 서로 배려하며 지낼 분 찾아요!",
      answers: {
        SLEEP_TIME: 3, // 50
        CLEAN_CYCLE: 2, // 75
        NOISE_SENSITIVITY: 2, // 75
        NOISE_CALL_FREQ: 2, // 75 -> raw noise 75
        ACTIVE_TIME: 3, // 50
        TEMP_PREFERENCE: 2, // 25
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
      password: "Test1234!",
      name: "박도윤",
      student_id: "20251003",
      department: "AI공학부",
      gender: "MALE",
      is_smoker: false,
      matching_status: "REQUEST_PENDING",
      bio: "과제 때문에 1시쯤 자는 편이지만 소등과 정숙은 꼭 지킵니다. 편하게 지낼 룸메 구해요.",
      answers: {
        SLEEP_TIME: 4, // 75
        CLEAN_CYCLE: 2, // 75
        NOISE_SENSITIVITY: 2, // 75
        NOISE_CALL_FREQ: 3, // 50 -> noise 62.5
        ACTIVE_TIME: 4, // 75
        TEMP_PREFERENCE: 2, // 25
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
      password: "Test1234!",
      name: "최지호",
      student_id: "20251004",
      department: "시각디자인학과",
      gender: "MALE",
      is_smoker: false,
      matching_status: "MATCHING_READY",
      bio: "야간 작업이 종종 있는 편이고 따뜻한 실내 온도를 좋아합니다. 자유롭고 쿨한 분위기 환영!",
      answers: {
        SLEEP_TIME: 4, // 75
        CLEAN_CYCLE: 3, // 50
        NOISE_SENSITIVITY: 3, // 50
        NOISE_CALL_FREQ: 3, // 50 -> noise 50
        ACTIVE_TIME: 4, // 75
        TEMP_PREFERENCE: 4, // 75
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
      password: "Test1234!",
      name: "정수빈",
      student_id: "20241005",
      department: "간호학과",
      gender: "FEMALE",
      is_smoker: false,
      matching_status: "MATCHING_READY",
      bio: "아침 실습이 많아 일찍 자고 깔끔하게 정리하는 편입니다. 정숙한 환경을 선호해요.",
      answers: {
        SLEEP_TIME: 2, // 25
        CLEAN_CYCLE: 1, // 100
        NOISE_SENSITIVITY: 1, // 100
        NOISE_CALL_FREQ: 1, // 100 -> noise 100
        ACTIVE_TIME: 2, // 25
        TEMP_PREFERENCE: 3, // 50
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
      password: "Test1234!",
      name: "한지민",
      student_id: "20251006",
      department: "경영학과",
      gender: "FEMALE",
      is_smoker: false,
      matching_status: "MATCHING_READY",
      bio: "주 3~4회 청소하고 23시쯤 취침합니다. 서로 생활 리듬 존중하면서 편하게 지내고 싶어요.",
      answers: {
        SLEEP_TIME: 2, // 25
        CLEAN_CYCLE: 2, // 75
        NOISE_SENSITIVITY: 2, // 75
        NOISE_CALL_FREQ: 2, // 75 -> noise 75
        ACTIVE_TIME: 2, // 25
        TEMP_PREFERENCE: 4, // 75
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
      password: "Test1234!",
      name: "오현우",
      student_id: "20231007",
      department: "기계공학과",
      gender: "MALE",
      is_smoker: true,
      matching_status: "MATCHING_READY",
      bio: "지정 흡연구역만 이용하며 방 안 청결은 철저히 관리합니다. 새벽 1시 전후로 잡니다.",
      answers: {
        SLEEP_TIME: 4, // 75
        CLEAN_CYCLE: 2, // 75
        NOISE_SENSITIVITY: 3, // 50
        NOISE_CALL_FREQ: 3, // 50 -> noise 50
        ACTIVE_TIME: 4, // 75
        TEMP_PREFERENCE: 2, // 25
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
      password: "Test1234!",
      name: "강태양",
      student_id: "20241008",
      department: "건축학과",
      gender: "MALE",
      is_smoker: true,
      matching_status: "MATCHING_READY",
      bio: "설계 스튜디오 일정으로 늦게 귀가할 때가 있지만 조용히 들어옵니다. 시원한 방 선호해요.",
      answers: {
        SLEEP_TIME: 5, // 100
        CLEAN_CYCLE: 3, // 50
        NOISE_SENSITIVITY: 4, // 25
        NOISE_CALL_FREQ: 3, // 50 -> noise 37.5
        ACTIVE_TIME: 5, // 100
        TEMP_PREFERENCE: 1, // 0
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

  const studentIds = {};
  for (const s of studentsSpec) {
    studentIds[s.key] = await ensureUser({
      ...s,
      role: "STUDENT",
    });
  }
  console.log(`[SEED] 테스트 학생 8명 계정 준비 완료 (student1~student8)`);

  const allStudentIdList = Object.values(studentIds);

  // 시연 재실행 시 현재 학기 잔여 매칭/신청 정리하여 깨끗한 초기 상태 보장
  await supabase
    .from("match_results")
    .delete()
    .eq("semester", currentSemester)
    .or(
      `user_a_id.in.(${allStudentIdList.join(",")}),user_b_id.in.(${allStudentIdList.join(",")})`
    );

  await supabase
    .from("match_requests")
    .delete()
    .eq("semester", currentSemester)
    .or(
      `sender_id.in.(${allStudentIdList.join(",")}),receiver_id.in.(${allStudentIdList.join(",")})`
    );

  // 5. 직전 학기(previousSemester) student2 확정 매칭 + 리뷰 2건 추가
  const s2Id = studentIds.student2;
  const s4Id = studentIds.student4;
  const s7Id = studentIds.student7;
  const [prevUserA, prevUserB] = s2Id < s4Id ? [s2Id, s4Id] : [s4Id, s2Id];

  let prevMatchId;
  const { data: existingPrevMatch } = await supabase
    .from("match_results")
    .select("id")
    .eq("semester", previousSemester)
    .or(`user_a_id.eq.${s2Id},user_b_id.eq.${s2Id}`)
    .maybeSingle();

  if (existingPrevMatch) {
    prevMatchId = existingPrevMatch.id;
  } else {
    const { data: createdPrevMatch, error: prevMatchErr } = await supabase
      .from("match_results")
      .insert({
        semester: previousSemester,
        user_a_id: prevUserA,
        user_b_id: prevUserB,
        match_type: "STUDENT_REQUEST",
        compatibility_score: 88.5,
        room_number: "글로벌빌리지 408호",
      })
      .select("id")
      .single();

    if (prevMatchErr || !createdPrevMatch) {
      throw new Error(
        `직전 학기 매칭 결과 생성 실패: ${prevMatchErr?.message}`
      );
    }
    prevMatchId = createdPrevMatch.id;
  }

  const student2Reviews = [
    {
      match_result_id: prevMatchId,
      semester: previousSemester,
      reviewer_id: s4Id,
      reviewee_id: s2Id,
      sleep_score: 60, // 3점
      clean_score: 80, // 4점
      noise_score: 80, // 4점
      active_score: 60, // 3점
      temp_score: 60, // 3점
      comment:
        "청소도 제때 잘 하고 밤에 이어폰을 꼭 써서 정말 편하게 지냈습니다. 다음 학기에도 추천하는 룸메이트예요!",
    },
    {
      match_result_id: prevMatchId,
      semester: previousSemester,
      reviewer_id: s7Id,
      reviewee_id: s2Id,
      sleep_score: 60, // 3점
      clean_score: 80, // 4점
      noise_score: 100, // 5점
      active_score: 40, // 2점
      temp_score: 40, // 2점
      comment:
        "통화는 항상 복도에서 해주고 실내 정숙 매너가 매우 좋았습니다. 취침 시간도 규칙적이라 함께 생활하기 좋았어요.",
    },
  ];

  const { error: revErr } = await supabase
    .from("roommate_reviews")
    .upsert(student2Reviews, {
      onConflict: "semester,reviewer_id,reviewee_id",
    });
  if (revErr) {
    throw new Error(`student2 직전 학기 리뷰 저장 실패: ${revErr.message}`);
  }
  console.log(`[SEED] student2 직전 학기(${previousSemester}) 리뷰 2건 저장 완료`);

  // 6. 8명 모두 survey_responses, user_weights, user_profiles 저장
  const computedFinalScores = {};

  for (const s of studentsSpec) {
    const uid = studentIds[s.key];
    const responseRows = [];
    const buckets = { sleep: [], clean: [], noise: [], active: [], temp: [] };

    for (const [code, selectedVal] of Object.entries(s.answers)) {
      const q = questionByCode.get(code);
      const opt = q.options.find((o) => o.value === selectedVal);
      if (!opt) {
        throw new Error(`선택지 매핑 실패: ${code} = ${selectedVal}`);
      }
      buckets[q.category].push(opt.score);
      responseRows.push({
        user_id: uid,
        question_id: q.id,
        semester: currentSemester,
        selected_value: selectedVal,
        score: opt.score,
      });
    }

    const rawScores = {
      sleep: round2(
        buckets.sleep.reduce((a, b) => a + b, 0) / buckets.sleep.length
      ),
      clean: round2(
        buckets.clean.reduce((a, b) => a + b, 0) / buckets.clean.length
      ),
      noise: round2(
        buckets.noise.reduce((a, b) => a + b, 0) / buckets.noise.length
      ),
      active: round2(
        buckets.active.reduce((a, b) => a + b, 0) / buckets.active.length
      ),
      temp: round2(
        buckets.temp.reduce((a, b) => a + b, 0) / buckets.temp.length
      ),
    };

    // 직전 학기 리뷰 조회 및 70% + 30% 보정
    const { data: prevRevs } = await supabase
      .from("roommate_reviews")
      .select("sleep_score, clean_score, noise_score, active_score, temp_score")
      .eq("reviewee_id", uid)
      .eq("semester", previousSemester);

    let finalScores = { ...rawScores };
    let reviewApplied = false;

    if (prevRevs && prevRevs.length > 0) {
      const cnt = prevRevs.length;
      const avg = {
        sleep: prevRevs.reduce((acc, r) => acc + Number(r.sleep_score), 0) / cnt,
        clean: prevRevs.reduce((acc, r) => acc + Number(r.clean_score), 0) / cnt,
        noise: prevRevs.reduce((acc, r) => acc + Number(r.noise_score), 0) / cnt,
        active:
          prevRevs.reduce((acc, r) => acc + Number(r.active_score), 0) / cnt,
        temp: prevRevs.reduce((acc, r) => acc + Number(r.temp_score), 0) / cnt,
      };
      finalScores = {
        sleep: round2(rawScores.sleep * 0.7 + avg.sleep * 0.3),
        clean: round2(rawScores.clean * 0.7 + avg.clean * 0.3),
        noise: round2(rawScores.noise * 0.7 + avg.noise * 0.3),
        active: round2(rawScores.active * 0.7 + avg.active * 0.3),
        temp: round2(rawScores.temp * 0.7 + avg.temp * 0.3),
      };
      reviewApplied = true;
    }

    computedFinalScores[s.key] = finalScores;

    const { error: respErr } = await supabase
      .from("survey_responses")
      .upsert(responseRows, { onConflict: "user_id,question_id,semester" });
    if (respErr) {
      throw new Error(`survey_responses 저장 실패(${s.key}): ${respErr.message}`);
    }

    const { error: weightErr } = await supabase.from("user_weights").upsert(
      {
        user_id: uid,
        ...s.weights,
      },
      { onConflict: "user_id" }
    );
    if (weightErr) {
      throw new Error(`user_weights 저장 실패(${s.key}): ${weightErr.message}`);
    }

    const { error: profErr } = await supabase.from("user_profiles").upsert(
      {
        user_id: uid,
        semester: currentSemester,
        raw_sleep: rawScores.sleep,
        raw_clean: rawScores.clean,
        raw_noise: rawScores.noise,
        raw_active: rawScores.active,
        raw_temp: rawScores.temp,
        final_sleep: finalScores.sleep,
        final_clean: finalScores.clean,
        final_noise: finalScores.noise,
        final_active: finalScores.active,
        final_temp: finalScores.temp,
        review_applied: reviewApplied,
        source_review_semester: reviewApplied ? previousSemester : null,
        bio: s.bio,
      },
      { onConflict: "user_id,semester" }
    );
    if (profErr) {
      throw new Error(`user_profiles 저장 실패(${s.key}): ${profErr.message}`);
    }
  }

  console.log("[SEED] 8명 설문 응답·가중치(100%)·성향 프로필 저장 완료");

  // 7. student3 → student1 매칭 신청(PENDING) 1건 생성
  const s1Spec = studentsSpec[0];
  const s3Spec = studentsSpec[2];
  const s1ToS2 = calculateCompatibility(
    computedFinalScores.student1,
    computedFinalScores.student2,
    s1Spec.weights
  );
  const s1ToS3 = calculateCompatibility(
    computedFinalScores.student1,
    computedFinalScores.student3,
    s1Spec.weights
  );
  const s1ToS4 = calculateCompatibility(
    computedFinalScores.student1,
    computedFinalScores.student4,
    s1Spec.weights
  );
  const s3ToS1 = calculateCompatibility(
    computedFinalScores.student3,
    computedFinalScores.student1,
    s3Spec.weights
  );

  const { error: reqInsertErr } = await supabase.from("match_requests").insert({
    semester: currentSemester,
    sender_id: studentIds.student3,
    receiver_id: studentIds.student1,
    compatibility_score: s3ToS1,
    status: "PENDING",
    message:
      "안녕하세요 민준님! 생활 패턴과 청결 기준이 잘 맞는 것 같아 룸메이트 매칭 신청드립니다. 확인 부탁드려요!",
  });

  if (reqInsertErr) {
    throw new Error(`매칭 신청 시드 생성 실패: ${reqInsertErr.message}`);
  }
  console.log(
    `[SEED] student3 → student1 PENDING 매칭 신청 1건 생성 완료 (적합도 ${s3ToS1}%)`
  );

  // 8. 학생 오류/건의 제보 2건 생성 (중복 방지)
  const feedbackSamples = [
    {
      user_id: studentIds.student1,
      category: "BUG",
      title: "모바일 화면에서 레이더 차트 라벨 간격 확인 요청",
      content:
        "아이폰 SE 크기 화면에서 5대 성향 레이더 차트를 볼 때 냉난방/활동시간 텍스트가 살짝 좁아 보입니다. 여백을 조금만 늘려주시면 더 보기 좋을 것 같습니다.",
      status: "OPEN",
      admin_reply: null,
    },
    {
      user_id: studentIds.student5,
      category: "MATCHING",
      title: "가중치 수정 후 AI 추천 순위 즉시 반영 여부 문의",
      content:
        "설문/가중치 수정 페이지에서 수면 가중치를 30%로 높여 저장했는데, 대시보드의 AI TOP 3 추천 순위가 바로 재계산되는지 궁금합니다.",
      status: "IN_PROGRESS",
      admin_reply:
        "문의 감사합니다! 가중치 저장 즉시 대시보드의 AI 적합도와 TOP 3 순위가 실시간으로 재계산됩니다.",
    },
  ];

  for (const fb of feedbackSamples) {
    const { data: existingFb } = await supabase
      .from("user_feedbacks")
      .select("id")
      .eq("user_id", fb.user_id)
      .eq("title", fb.title)
      .maybeSingle();

    if (!existingFb) {
      const { error: fbErr } = await supabase
        .from("user_feedbacks")
        .insert(fb);
      if (fbErr) {
        throw new Error(`피드백 시드 생성 실패: ${fbErr.message}`);
      }
    }
  }
  console.log("[SEED] 학생 오류/건의 제보 샘플 2건 준비 완료");

  // 9. 신규 온보딩/설문 시연용 재학생 계정 (SURVEY_PENDING, 설문·가중치 미완료)
  const testStudentId = await ensureUser({
    email: "test@dsu.ac.kr",
    password: "Test1234!",
    name: "홍길동",
    student_id: "20261099",
    department: "소프트웨어학과",
    gender: "MALE",
    is_smoker: false,
    role: "STUDENT",
    matching_status: "SURVEY_PENDING",
  });

  // test@dsu.ac.kr은 매번 깨끗한 설문 미완료(신규 가입 직후) 상태로 초기화
  await supabase.from("survey_responses").delete().eq("user_id", testStudentId);
  await supabase.from("user_weights").delete().eq("user_id", testStudentId);
  await supabase.from("user_profiles").delete().eq("user_id", testStudentId);
  await supabase
    .from("match_requests")
    .delete()
    .or(`sender_id.eq.${testStudentId},receiver_id.eq.${testStudentId}`);
  await supabase
    .from("match_results")
    .delete()
    .or(`user_a_id.eq.${testStudentId},user_b_id.eq.${testStudentId}`);

  console.log(
    `[SEED] 신규 온보딩 테스트 학생 계정 준비 완료: test@dsu.ac.kr (${testStudentId}, SURVEY_PENDING)`
  );

  console.log("\n========================================================");
  console.log(" 시연용 시드 데이터 적재 완료!");
  console.log("========================================================");
  console.log(" [관리자]       admin@dsu.ac.kr / Admin1234!");
  console.log(" [신규 테스트]  test@dsu.ac.kr / Test1234! (설문 미완료 · 온보딩 시연용)");
  console.log(" [학생 8명]     student1@dsu.ac.kr ~ student8@dsu.ac.kr / Test1234!");
  console.log("--------------------------------------------------------");
  console.log(" student1(김민준) 로그인 시 AI 추천 TOP 3 예상 적합도:");
  console.log(`   1위 student2(이서준): ${s1ToS2.toFixed(1)}% (직전 학기 리뷰 2건 반영)`);
  console.log(`   2위 student3(박도윤): ${s1ToS3.toFixed(1)}% (받은 신청 1건 대기 중)`);
  console.log(`   3위 student4(최지호): ${s1ToS4.toFixed(1)}%`);
  console.log("========================================================");
}

main().catch((err) => {
  console.error("[SEED ERROR]", err.message ?? err);
  process.exit(1);
});
