import { NextResponse } from "next/server";
import { requireAdminApi } from "@/lib/auth/admin-guard";
import {
  CURRENT_SEMESTER,
  DEFAULT_TRAIT_WEIGHTS,
} from "@/lib/constants/domain";
import {
  calculateCompatibility,
  extractFinalScores,
} from "@/lib/domain/scoring";
import type {
  MatchRequestRow,
  MatchResultRow,
  UserProfileRow,
  UserRow,
  UserWeightRow,
} from "@/types/database";
import type { TraitScores, TraitWeights } from "@/types/domain";

const NEUTRAL_SCORES: TraitScores = {
  sleep: 50,
  clean: 50,
  noise: 50,
  active: 50,
  temp: 50,
};

export async function POST() {
  try {
    const auth = await requireAdminApi();
    if (!auth.ok) return auth.response;

    const { db } = auth;

    // 1. 이번 학기 이미 확정 매칭된 인원 제외 집합
    const [{ data: existingMatches }, { data: candidates, error: userError }] =
      await Promise.all([
        db
          .from("match_results")
          .select("user_a_id, user_b_id")
          .eq("semester", CURRENT_SEMESTER)
          .returns<Pick<MatchResultRow, "user_a_id" | "user_b_id">[]>(),
        db
          .from("users")
          .select(
            "id, name, student_id, department, gender, is_smoker, matching_status"
          )
          .eq("role", "STUDENT")
          .eq("is_active", true)
          .eq("email_verified", true)
          .in("matching_status", ["MATCHING_READY", "REQUEST_PENDING"])
          .returns<
            Pick<
              UserRow,
              | "id"
              | "name"
              | "student_id"
              | "department"
              | "gender"
              | "is_smoker"
              | "matching_status"
            >[]
          >(),
      ]);

    if (userError) {
      return NextResponse.json(
        { message: "미매칭 대상 학생 목록 조회 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    const alreadyMatchedIds = new Set<string>();
    (existingMatches ?? []).forEach((m) => {
      alreadyMatchedIds.add(m.user_a_id);
      alreadyMatchedIds.add(m.user_b_id);
    });

    const eligible = (candidates ?? []).filter(
      (u) => u.gender !== null && !alreadyMatchedIds.has(u.id)
    );

    if (eligible.length < 2) {
      return NextResponse.json(
        {
          message:
            "일괄 배정 가능한 미매칭 인원이 2명 미만입니다. (설문 완료 및 인증된 미매칭 재학생 기준)",
          createdPairsCount: 0,
          matchedStudentsCount: 0,
          remainingUnmatchedCount: eligible.length,
          pairs: [],
        },
        { status: 200 }
      );
    }

    const eligibleIds = eligible.map((u) => u.id);

    const [{ data: profiles }, { data: weights }] = await Promise.all([
      db
        .from("user_profiles")
        .select("*")
        .eq("semester", CURRENT_SEMESTER)
        .in("user_id", eligibleIds)
        .returns<UserProfileRow[]>(),
      db
        .from("user_weights")
        .select(
          "user_id, sleep_weight, clean_weight, noise_weight, active_weight, temp_weight"
        )
        .in("user_id", eligibleIds)
        .returns<
          Pick<
            UserWeightRow,
            | "user_id"
            | "sleep_weight"
            | "clean_weight"
            | "noise_weight"
            | "active_weight"
            | "temp_weight"
          >[]
        >(),
    ]);

    const profileMap = new Map<string, TraitScores>();
    (profiles ?? []).forEach((p) => {
      profileMap.set(p.user_id, extractFinalScores(p));
    });

    const weightMap = new Map<string, TraitWeights>();
    (weights ?? []).forEach((w) => {
      weightMap.set(w.user_id, {
        sleep_weight: w.sleep_weight,
        clean_weight: w.clean_weight,
        noise_weight: w.noise_weight,
        active_weight: w.active_weight,
        temp_weight: w.temp_weight,
      });
    });

    // 2. 하드 필터(성별 + 흡연 여부) 4그룹으로 분할
    const groups = new Map<string, typeof eligible>();
    for (const student of eligible) {
      const key = `${student.gender}_${student.is_smoker}`;
      const list = groups.get(key) ?? [];
      list.push(student);
      groups.set(key, list);
    }

    // 3. 각 그룹 내부에서 상호 적합도 내림차순 탐욕적 1:1 매칭
    const selectedPairs: Array<{
      userA: (typeof eligible)[number];
      userB: (typeof eligible)[number];
      score: number;
    }> = [];

    for (const groupMembers of groups.values()) {
      if (groupMembers.length < 2) continue;

      const pairScores: Array<{
        i: number;
        j: number;
        score: number;
      }> = [];

      for (let i = 0; i < groupMembers.length; i++) {
        for (let j = i + 1; j < groupMembers.length; j++) {
          const u1 = groupMembers[i];
          const u2 = groupMembers[j];
          const s1 = profileMap.get(u1.id) ?? NEUTRAL_SCORES;
          const s2 = profileMap.get(u2.id) ?? NEUTRAL_SCORES;
          const w1 = weightMap.get(u1.id) ?? DEFAULT_TRAIT_WEIGHTS;
          const w2 = weightMap.get(u2.id) ?? DEFAULT_TRAIT_WEIGHTS;

          const score12 = calculateCompatibility(s1, s2, w1).score;
          const score21 = calculateCompatibility(s2, s1, w2).score;
          const mutualScore = Math.round(((score12 + score21) / 2) * 10) / 10;

          pairScores.push({ i, j, score: mutualScore });
        }
      }

      pairScores.sort((a, b) => b.score - a.score);

      const used = new Set<number>();
      for (const candidatePair of pairScores) {
        if (used.has(candidatePair.i) || used.has(candidatePair.j)) continue;
        used.add(candidatePair.i);
        used.add(candidatePair.j);

        const first = groupMembers[candidatePair.i];
        const second = groupMembers[candidatePair.j];
        const [userA, userB] =
          first.id < second.id ? [first, second] : [second, first];

        selectedPairs.push({
          userA,
          userB,
          score: candidatePair.score,
        });
      }
    }

    if (selectedPairs.length === 0) {
      return NextResponse.json(
        {
          message:
            "동일한 성별·흡연 여부 그룹 내에 2명 이상 남아 있는 미매칭 인원이 없어 배정된 쌍이 없습니다.",
          createdPairsCount: 0,
          matchedStudentsCount: 0,
          remainingUnmatchedCount: eligible.length,
          pairs: [],
        },
        { status: 200 }
      );
    }

    const nowIso = new Date().toISOString();
    const insertedRows = selectedPairs.map((pair) => ({
      semester: CURRENT_SEMESTER,
      user_a_id: pair.userA.id,
      user_b_id: pair.userB.id,
      match_type: "ADMIN_BATCH" as const,
      compatibility_score: pair.score,
      matched_at: nowIso,
    }));

    const { error: insertError } = await db
      .from("match_results")
      .insert(insertedRows);

    if (insertError) {
      return NextResponse.json(
        {
          message:
            "일괄 배정 결과를 저장하는 중 오류가 발생했습니다. 중복 매칭 여부를 확인해 주세요.",
        },
        { status: 500 }
      );
    }

    const newlyMatchedIds = selectedPairs.flatMap((pair) => [
      pair.userA.id,
      pair.userB.id,
    ]);

    // 4. 배정된 인원들의 users.matching_status = 'MATCHED' 업데이트
    await db
      .from("users")
      .update({ matching_status: "MATCHED" })
      .in("id", newlyMatchedIds);

    // 5. 배정된 인원들이 연관된 잔여 PENDING 매칭 신청 모두 자동 취소
    const { data: leftoverPending } = await db
      .from("match_requests")
      .select("id")
      .eq("semester", CURRENT_SEMESTER)
      .eq("status", "PENDING")
      .or(
        `sender_id.in.(${newlyMatchedIds.join(",")}),receiver_id.in.(${newlyMatchedIds.join(",")})`
      )
      .returns<Pick<MatchRequestRow, "id">[]>();

    const leftoverIds = (leftoverPending ?? []).map((r) => r.id);
    if (leftoverIds.length > 0) {
      await db
        .from("match_requests")
        .update({ status: "CANCELED", responded_at: nowIso })
        .in("id", leftoverIds);
    }

    const remainingUnmatchedCount = eligible.length - newlyMatchedIds.length;

    return NextResponse.json(
      {
        message: `하드 필터 기준 1:1 자동 일괄 배정을 완료했습니다. (총 ${selectedPairs.length}쌍 / ${newlyMatchedIds.length}명 배정 완료, 잔여 ${remainingUnmatchedCount}명)`,
        createdPairsCount: selectedPairs.length,
        matchedStudentsCount: newlyMatchedIds.length,
        remainingUnmatchedCount,
        pairs: selectedPairs.map((p) => ({
          userAName: p.userA.name,
          userBName: p.userB.name,
          gender: p.userA.gender,
          isSmoker: p.userA.is_smoker,
          compatibilityScore: p.score,
        })),
      },
      { status: 200 }
    );
  } catch {
    return NextResponse.json(
      { message: "미매칭자 일괄 배정 실행 중 서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
