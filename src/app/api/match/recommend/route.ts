import { NextResponse, type NextRequest } from "next/server";
import {
  AI_RECOMMENDATION_TOP_N,
  CURRENT_SEMESTER,
  getPreviousSemester,
} from "@/lib/constants/domain";
import {
  formatStudentYearBadge,
  type PairRequestState,
  type RecommendedCandidate,
  type RecommendResponsePayload,
} from "@/lib/domain/matching";
import {
  calculateCompatibility,
  extractFinalScores,
  isWeightSumValid,
} from "@/lib/domain/scoring";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import type {
  MatchRequestRow,
  MatchResultRow,
  RoommateReviewRow,
  UserProfileRow,
  UserRow,
  UserWeightRow,
} from "@/types/database";

export async function GET(request: NextRequest) {
  try {
    if (!hasSupabaseEnv()) {
      return NextResponse.json(
        {
          message:
            "Supabase 환경변수가 설정되지 않았습니다. .env.local 파일을 확인해 주세요.",
        },
        { status: 500 }
      );
    }

    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { message: "로그인이 필요한 기능입니다." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const parsedOffset = Number.parseInt(searchParams.get("offset") ?? "0", 10);
    const parsedLimit = Number.parseInt(
      searchParams.get("limit") ?? String(AI_RECOMMENDATION_TOP_N),
      10
    );

    const offset = Number.isFinite(parsedOffset) && parsedOffset >= 0 ? parsedOffset : 0;
    const limit =
      Number.isFinite(parsedLimit) && parsedLimit >= 1
        ? Math.min(parsedLimit, 12)
        : AI_RECOMMENDATION_TOP_N;

    // 1. 본인 계정·성향 프로필·가중치 조회
    const [{ data: me }, { data: myProfile }, { data: myWeights }] =
      await Promise.all([
        supabase
          .from("users")
          .select(
            "id, role, gender, is_smoker, matching_status, email_verified, is_active"
          )
          .eq("id", user.id)
          .maybeSingle<
            Pick<
              UserRow,
              | "id"
              | "role"
              | "gender"
              | "is_smoker"
              | "matching_status"
              | "email_verified"
              | "is_active"
            >
          >(),
        supabase
          .from("user_profiles")
          .select("*")
          .eq("user_id", user.id)
          .eq("semester", CURRENT_SEMESTER)
          .maybeSingle<UserProfileRow>(),
        supabase
          .from("user_weights")
          .select(
            "sleep_weight, clean_weight, noise_weight, active_weight, temp_weight"
          )
          .eq("user_id", user.id)
          .maybeSingle<
            Pick<
              UserWeightRow,
              | "sleep_weight"
              | "clean_weight"
              | "noise_weight"
              | "active_weight"
              | "temp_weight"
            >
          >(),
      ]);

    if (!me || me.role !== "STUDENT" || !me.is_active) {
      return NextResponse.json(
        { message: "재학생 활성 계정만 AI 룸메이트 추천을 이용할 수 있습니다." },
        { status: 403 }
      );
    }

    if (!me.email_verified && !user.email_confirmed_at) {
      return NextResponse.json(
        { message: "동서대학교 웹메일(@dsu.ac.kr) 인증을 먼저 완료해 주세요." },
        { status: 403 }
      );
    }

    if (me.matching_status === "MATCHED") {
      return NextResponse.json(
        {
          message:
            "이미 이번 학기 룸메이트 매칭이 확정되어 추가 추천을 이용할 수 없습니다.",
        },
        { status: 400 }
      );
    }

    if (!me.gender || !myProfile || !myWeights || !isWeightSumValid(myWeights)) {
      return NextResponse.json(
        {
          message:
            "생활 습관 설문과 5대 영역 가중치(합계 100%) 설정을 먼저 완료해 주세요.",
        },
        { status: 400 }
      );
    }

    // 2. 이미 이번 학기에 확정 매칭(match_results)된 인원 집합 구성
    const matchedUserIds = new Set<string>();
    if (process.env.SUPABASE_SERVICE_ROLE_KEY) {
      const adminClient = createSupabaseAdminClient();
      const { data: semesterMatches } = await adminClient
        .from("match_results")
        .select("user_a_id, user_b_id")
        .eq("semester", CURRENT_SEMESTER)
        .returns<Pick<MatchResultRow, "user_a_id" | "user_b_id">[]>();

      (semesterMatches ?? []).forEach((row) => {
        matchedUserIds.add(row.user_a_id);
        matchedUserIds.add(row.user_b_id);
      });
    } else {
      const { data: myMatch } = await supabase
        .from("match_results")
        .select("user_a_id, user_b_id")
        .eq("semester", CURRENT_SEMESTER)
        .or(`user_a_id.eq.${user.id},user_b_id.eq.${user.id}`)
        .returns<Pick<MatchResultRow, "user_a_id" | "user_b_id">[]>();

      (myMatch ?? []).forEach((row) => {
        matchedUserIds.add(row.user_a_id);
        matchedUserIds.add(row.user_b_id);
      });
    }

    if (matchedUserIds.has(user.id)) {
      return NextResponse.json(
        {
          message:
            "이미 이번 학기 룸메이트 매칭이 확정되어 추가 추천을 이용할 수 없습니다.",
        },
        { status: 400 }
      );
    }

    // 3. 하드 필터(gender, is_smoker) + 이메일 인증(email_verified) + 미확정 재학생 후보 조회
    const { data: candidateUsers, error: candidateError } = await supabase
      .from("users")
      .select(
        "id, name, department, student_id, gender, is_smoker, matching_status"
      )
      .eq("role", "STUDENT")
      .eq("is_active", true)
      .eq("email_verified", true)
      .eq("gender", me.gender)
      .eq("is_smoker", me.is_smoker)
      .neq("matching_status", "MATCHED")
      .neq("id", user.id)
      .returns<
        Pick<
          UserRow,
          | "id"
          | "name"
          | "department"
          | "student_id"
          | "gender"
          | "is_smoker"
          | "matching_status"
        >[]
      >();

    if (candidateError) {
      return NextResponse.json(
        { message: "추천 후보 목록을 조회하는 중 오류가 발생했습니다." },
        { status: 500 }
      );
    }

    const eligibleUsers = (candidateUsers ?? []).filter(
      (candidate) => !matchedUserIds.has(candidate.id)
    );

    const previousSemester = getPreviousSemester(CURRENT_SEMESTER);

    if (eligibleUsers.length === 0) {
      const emptyPayload: RecommendResponsePayload = {
        semester: CURRENT_SEMESTER,
        previousSemester,
        totalCandidates: 0,
        offset,
        limit,
        hasMore: false,
        items: [],
      };
      return NextResponse.json(emptyPayload, { status: 200 });
    }

    const candidateIds = eligibleUsers.map((c) => c.id);

    // 4. 같은 학기 성향 프로필, 진행 중인 매칭 신청, 직전 학기 리뷰 건수 일괄 조회
    const [{ data: candidateProfiles }, { data: pendingRequests }, { data: prevReviews }] =
      await Promise.all([
        supabase
          .from("user_profiles")
          .select("*")
          .eq("semester", CURRENT_SEMESTER)
          .in("user_id", candidateIds)
          .returns<UserProfileRow[]>(),
        supabase
          .from("match_requests")
          .select("id, sender_id, receiver_id, status")
          .eq("semester", CURRENT_SEMESTER)
          .eq("status", "PENDING")
          .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
          .returns<
            Pick<MatchRequestRow, "id" | "sender_id" | "receiver_id" | "status">[]
          >(),
        supabase
          .from("roommate_reviews")
          .select("reviewee_id, reviewer_id")
          .eq("semester", previousSemester)
          .in("reviewee_id", candidateIds)
          .returns<Pick<RoommateReviewRow, "reviewee_id" | "reviewer_id">[]>(),
      ]);

    const profileMap = new Map<string, UserProfileRow>();
    (candidateProfiles ?? []).forEach((p) => profileMap.set(p.user_id, p));

    const uniqueReviewersByReviewee = new Map<string, Set<string>>();
    (prevReviews ?? []).forEach((r) => {
      const set = uniqueReviewersByReviewee.get(r.reviewee_id) ?? new Set<string>();
      set.add(r.reviewer_id);
      uniqueReviewersByReviewee.set(r.reviewee_id, set);
    });
    const reviewCountMap = new Map<string, number>();
    uniqueReviewersByReviewee.forEach((set, revieweeId) => {
      reviewCountMap.set(revieweeId, set.size);
    });

    const requestStateMap = new Map<
      string,
      { state: PairRequestState; requestId: string }
    >();
    (pendingRequests ?? []).forEach((req) => {
      if (req.sender_id === user.id) {
        requestStateMap.set(req.receiver_id, {
          state: "SENT_PENDING",
          requestId: req.id,
        });
      } else if (req.receiver_id === user.id) {
        requestStateMap.set(req.sender_id, {
          state: "RECEIVED_PENDING",
          requestId: req.id,
        });
      }
    });

    // 5. 적합도 계산 및 내림차순 정렬
    const myFinalScores = extractFinalScores(myProfile);

    const scoredCandidates = eligibleUsers
      .map((candidate) => {
        const profile = profileMap.get(candidate.id);
        if (!profile || !candidate.gender) {
          return null;
        }

        const candidateScores = extractFinalScores(profile);
        const compatibility = calculateCompatibility(
          myFinalScores,
          candidateScores,
          myWeights
        );
        const pairReq = requestStateMap.get(candidate.id);

        return {
          id: candidate.id,
          name: candidate.name,
          department: candidate.department,
          studentIdPrefix: formatStudentYearBadge(candidate.student_id),
          gender: candidate.gender,
          isSmoker: candidate.is_smoker,
          matchingStatus: candidate.matching_status,
          compatibilityScore: compatibility.score,
          scores: candidateScores,
          bio: profile.bio,
          reviewApplied: profile.review_applied,
          prevReviewCount: reviewCountMap.get(candidate.id) ?? 0,
          topMatchTraits: compatibility.topMatchTraits.map((item) => ({
            category: item.category,
            label: item.label,
            similarity: item.similarity,
            weight: item.weight,
          })),
          requestState: pairReq?.state ?? ("NONE" as PairRequestState),
          requestId: pairReq?.requestId ?? null,
          updatedAt: profile.updated_at,
        };
      })
      .filter((item): item is NonNullable<typeof item> => item !== null)
      .sort((a, b) => {
        if (b.compatibilityScore !== a.compatibilityScore) {
          return b.compatibilityScore - a.compatibilityScore;
        }
        if (a.reviewApplied !== b.reviewApplied) {
          return a.reviewApplied ? -1 : 1;
        }
        if (b.updatedAt !== a.updatedAt) {
          return b.updatedAt.localeCompare(a.updatedAt);
        }
        return a.id.localeCompare(b.id);
      });

    const totalCandidates = scoredCandidates.length;
    const sliced: RecommendedCandidate[] = scoredCandidates
      .slice(offset, offset + limit)
      .map((candidate, idx) => ({
        id: candidate.id,
        rank: offset + idx + 1,
        name: candidate.name,
        department: candidate.department,
        studentIdPrefix: candidate.studentIdPrefix,
        gender: candidate.gender,
        isSmoker: candidate.isSmoker,
        matchingStatus: candidate.matchingStatus,
        compatibilityScore: candidate.compatibilityScore,
        scores: candidate.scores,
        bio: candidate.bio,
        reviewApplied: candidate.reviewApplied,
        prevReviewCount: candidate.prevReviewCount,
        topMatchTraits: candidate.topMatchTraits,
        requestState: candidate.requestState,
        requestId: candidate.requestId,
      }));

    const payload: RecommendResponsePayload = {
      semester: CURRENT_SEMESTER,
      previousSemester,
      totalCandidates,
      offset,
      limit,
      hasMore: offset + limit < totalCandidates,
      items: sliced,
    };

    return NextResponse.json(payload, { status: 200 });
  } catch {
    return NextResponse.json(
      { message: "AI 룸메이트 추천 계산 중 서버 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
