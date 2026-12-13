import Link from "next/link";
import {
  Bug,
  CheckCircle2,
  ClipboardList,
  Inbox,
  MessageSquareHeart,
  SlidersHorizontal,
} from "lucide-react";
import {
  CURRENT_SEMESTER,
  GENDER_LABELS,
  MATCHING_STATUS_LABELS,
  TRAIT_METADATA,
  TRAIT_ORDER,
  getSurveyDeadlineInfo,
} from "@/lib/constants/domain";
import {
  deduplicateLatestReviewsByReviewer,
  extractFinalScores,
} from "@/lib/domain/scoring";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import { MatchedRoommateCard } from "@/components/dashboard/MatchedRoommateCard";
import { RecommendationSection } from "@/components/match/RecommendationSection";
import { SurveyOnboardingBanner } from "@/components/survey/SurveyOnboardingBanner";
import { TraitRadarPreview } from "@/components/survey/TraitRadarPreview";
import type {
  MatchResultRow,
  RoommateReviewRow,
  UserProfileRow,
  UserRow,
  UserWeightRow,
} from "@/types/database";
import type { GenderType, MatchingStatus, TraitScores, TraitWeights } from "@/types/domain";

export const dynamic = "force-dynamic";

export default async function StudentDashboardPage() {
  const deadline = getSurveyDeadlineInfo();

  let userName = "재학생";
  let matchingStatus: MatchingStatus = "SURVEY_PENDING";
  let gender: GenderType | null = null;
  let isSmoker = false;
  let userProfile: UserProfileRow | null = null;
  let userWeights: TraitWeights | null = null;
  let pendingReceivedCount = 0;
  let pendingSentCount = 0;
  let receivedReviewCount = 0;
  let matchedCardData: {
    partner: {
      id: string;
      name: string;
      email: string;
      department: string | null;
      studentId: string | null;
      gender: GenderType | null;
      isSmoker: boolean;
      bio: string | null;
    };
    matchInfo: {
      compatibilityScore: number | null;
      roomNumber: string | null;
      matchType: MatchResultRow["match_type"];
      matchedAt: string;
    };
  } | null = null;

  if (hasSupabaseEnv()) {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const [
        { data: profile },
        { data: traitProfile },
        { data: weights },
        { data: pendingReqs },
        { data: matchResult },
        { data: receivedReviews },
      ] = await Promise.all([
        supabase
          .from("users")
          .select("name, matching_status, gender, is_smoker")
          .eq("id", user.id)
          .maybeSingle<{
            name: string;
            matching_status: MatchingStatus;
            gender: GenderType | null;
            is_smoker: boolean;
          }>(),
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
        supabase
          .from("match_requests")
          .select("sender_id, receiver_id")
          .eq("semester", CURRENT_SEMESTER)
          .eq("status", "PENDING")
          .or(`sender_id.eq.${user.id},receiver_id.eq.${user.id}`)
          .returns<{ sender_id: string; receiver_id: string }[]>(),
        supabase
          .from("match_results")
          .select("*")
          .eq("semester", CURRENT_SEMESTER)
          .or(`user_a_id.eq.${user.id},user_b_id.eq.${user.id}`)
          .maybeSingle<MatchResultRow>(),
        supabase
          .from("roommate_reviews")
          .select("reviewer_id, created_at, updated_at")
          .eq("reviewee_id", user.id)
          .returns<
            Pick<RoommateReviewRow, "reviewer_id" | "created_at" | "updated_at">[]
          >(),
      ]);

      receivedReviewCount = deduplicateLatestReviewsByReviewer(
        receivedReviews ?? []
      ).length;

      if (profile) {
        userName = profile.name;
        matchingStatus = profile.matching_status;
        gender = profile.gender;
        isSmoker = profile.is_smoker;
      }
      userProfile = traitProfile ?? null;
      userWeights = weights ?? null;

      (pendingReqs ?? []).forEach((req) => {
        if (req.receiver_id === user.id) pendingReceivedCount += 1;
        if (req.sender_id === user.id) pendingSentCount += 1;
      });

      if (matchResult) {
        matchingStatus = "MATCHED";
        const partnerId =
          matchResult.user_a_id === user.id
            ? matchResult.user_b_id
            : matchResult.user_a_id;

        const [{ data: partnerUser }, { data: partnerProfile }] =
          await Promise.all([
            supabase
              .from("users")
              .select(
                "id, name, email, department, student_id, gender, is_smoker"
              )
              .eq("id", partnerId)
              .maybeSingle<
                Pick<
                  UserRow,
                  | "id"
                  | "name"
                  | "email"
                  | "department"
                  | "student_id"
                  | "gender"
                  | "is_smoker"
                >
              >(),
            supabase
              .from("user_profiles")
              .select("bio")
              .eq("user_id", partnerId)
              .eq("semester", CURRENT_SEMESTER)
              .maybeSingle<Pick<UserProfileRow, "bio">>(),
          ]);

        if (partnerUser) {
          matchedCardData = {
            partner: {
              id: partnerUser.id,
              name: partnerUser.name,
              email: partnerUser.email,
              department: partnerUser.department,
              studentId: partnerUser.student_id,
              gender: partnerUser.gender,
              isSmoker: partnerUser.is_smoker,
              bio: partnerProfile?.bio ?? null,
            },
            matchInfo: {
              compatibilityScore: matchResult.compatibility_score,
              roomNumber: matchResult.room_number,
              matchType: matchResult.match_type,
              matchedAt: matchResult.matched_at,
            },
          };
        }
      }
    }
  }

  const finalScores: TraitScores | null = userProfile
    ? extractFinalScores(userProfile)
    : null;

  const isSurveyCompleted = Boolean(finalScores && userWeights);

  const quickMenuItems = [
    {
      href: "/survey",
      title: "설문·가중치 수정",
      description: "5대 성향 응답 및 100% 가중치 조절",
      icon: SlidersHorizontal,
      badge: matchingStatus === "SURVEY_PENDING" ? "필수" : null,
    },
    {
      href: "/requests",
      title: "매칭 신청 현황",
      description: `받은 신청 ${pendingReceivedCount}건 · 보낸 신청 ${pendingSentCount}건`,
      icon: Inbox,
      badge: pendingReceivedCount > 0 ? `받은 ${pendingReceivedCount}` : null,
    },
    {
      href: receivedReviewCount > 0 ? "/reviews?tab=received" : "/reviews",
      title: "룸메이트 리뷰",
      description:
        receivedReviewCount > 0
          ? `나에게 작성된 리뷰 ${receivedReviewCount}건 확인 및 작성`
          : "리뷰 작성 및 나에게 작성된 리뷰 확인",
      icon: MessageSquareHeart,
      badge: receivedReviewCount > 0 ? `받은 ${receivedReviewCount}` : null,
    },
    {
      href: "/feedback",
      title: "오류 제보·피드백",
      description: "매칭 오류나 개선 의견 전달",
      icon: Bug,
      badge: null,
    },
  ];

  return (
    <div className="space-y-6">
      {/* 상단 상태 배너 또는 확정 룸메이트 카드 */}
      {matchingStatus === "SURVEY_PENDING" ? (
        <SurveyOnboardingBanner
          userName={userName}
          matchingStatus={matchingStatus}
          deadline={{
            semester: deadline.semester,
            formattedDate: deadline.formattedDate,
            daysRemaining: deadline.daysRemaining,
            isExpired: deadline.isExpired,
          }}
          showStartButton
        />
      ) : (
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-rose-600">
                {CURRENT_SEMESTER}학기 동서대학교 기숙사 룸메이트 매칭
              </p>
              <h1 className="mt-1 text-2xl font-bold text-slate-900">
                {userName}님의 매칭 대시보드
              </h1>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-xs font-medium text-slate-600">
                <span
                  className={`rounded-full px-2.5 py-1 font-semibold ring-1 ${
                    matchingStatus === "MATCHED"
                      ? "bg-emerald-50 text-emerald-700 ring-emerald-200"
                      : matchingStatus === "REQUEST_PENDING"
                        ? "bg-amber-50 text-amber-800 ring-amber-200"
                        : "bg-sky-50 text-sky-700 ring-sky-200"
                  }`}
                >
                  {MATCHING_STATUS_LABELS[matchingStatus]}
                </span>
                {gender && (
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
                    성별: {GENDER_LABELS[gender]}
                  </span>
                )}
                <span className="rounded-full bg-slate-100 px-2.5 py-1 text-slate-700">
                  흡연: {isSmoker ? "흡연" : "비흡연"}
                </span>
              </div>
            </div>

            <Link
              href="/survey"
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
            >
              <SlidersHorizontal className="h-4 w-4" />
              설문·가중치 수정
            </Link>
          </div>
        </div>
      )}

      {/* 확정된 룸메이트 카드 (MATCHED 상태) */}
      {matchingStatus === "MATCHED" && matchedCardData && (
        <MatchedRoommateCard
          semester={CURRENT_SEMESTER}
          partner={matchedCardData.partner}
          matchInfo={matchedCardData.matchInfo}
        />
      )}

      {/* 빠른 이동 메뉴 4종 */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {quickMenuItems.map((item) => {
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className="group flex items-start justify-between rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-rose-300 hover:shadow-sm"
            >
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-700 transition group-hover:bg-rose-50 group-hover:text-rose-600">
                    <Icon className="h-4 w-4" />
                  </span>
                  <span className="text-sm font-bold text-slate-900">
                    {item.title}
                  </span>
                </div>
                <p className="text-xs text-slate-500">{item.description}</p>
              </div>
              {item.badge && (
                <span className="shrink-0 rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </section>

      {/* 메인 본문: 내 5대 성향 오각형 레이더 차트 + AI TOP 3 추천 */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* 좌측: 내 5대 성향 레이더 차트 및 점수/가중치 요약 */}
        <div className="space-y-5 lg:col-span-5">
          {isSurveyCompleted && finalScores && userWeights ? (
            <>
              <TraitRadarPreview
                rawScores={finalScores}
                weights={userWeights}
              />

              <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
                <h2 className="text-sm font-bold text-slate-900">
                  내 5대 영역 점수 & 가중치(100%)
                </h2>
                <p className="mt-1 text-xs text-slate-500">
                  {userProfile?.review_applied
                    ? `본인 설문 원점수(70%) + 직전 학기(${userProfile.source_review_semester}) 룸메이트 평점(30%) 보정 적용`
                    : "본인 설문 원점수 기준으로 AI 적합도를 계산합니다."}
                </p>

                <div className="mt-4 space-y-2">
                  {TRAIT_ORDER.map((category) => {
                    const meta = TRAIT_METADATA[category];
                    const score = finalScores[category];
                    const weight = userWeights[meta.weightColumn];
                    return (
                      <div
                        key={category}
                        className="flex items-center justify-between rounded-xl bg-slate-50 px-3.5 py-2 text-xs"
                      >
                        <span className="font-bold text-slate-800">
                          {meta.label}
                        </span>
                        <div className="flex items-center gap-2.5">
                          <span className="font-semibold text-slate-600">
                            {score}점
                          </span>
                          <span className="rounded-md bg-rose-50 px-2 py-0.5 font-bold text-rose-700">
                            {weight}%
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {userProfile?.bio && (
                  <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                    <p className="text-[11px] font-semibold text-slate-500">
                      나의 한 줄 소개
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-slate-800">
                      {userProfile.bio}
                    </p>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
                <ClipboardList className="h-6 w-6" />
              </div>
              <h2 className="mt-3 text-base font-bold text-slate-900">
                내 5대 성향 레이더 차트가 비어 있습니다
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-500">
                생활 습관 설문과 5대 영역 가중치(합계 100%)를 완료하면 나의
                오각형 성향 차트와 AI 룸메이트 TOP 3 추천이 활성화됩니다.
              </p>
              <Link
                href="/survey"
                className="mt-4 inline-flex items-center justify-center rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700"
              >
                지금 설문 시작하기
              </Link>
            </div>
          )}
        </div>

        {/* 우측: AI 추천 TOP 3 목록 */}
        <div className="lg:col-span-7">
          {matchingStatus === "MATCHED" ? (
            <div className="rounded-2xl border border-emerald-200 bg-white p-8 text-center shadow-xs">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                <CheckCircle2 className="h-6 w-6" />
              </div>
              <h2 className="mt-3 text-base font-bold text-slate-900">
                이번 학기 룸메이트 매칭이 확정되었습니다
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                한 학기에 1인당 1건의 확정 매칭만 허용되므로 추가 AI 추천과 신규
                매칭 신청이 종료되었습니다. 상단의 확정 룸메이트 카드에서 상세
                비교 및 리뷰 메뉴를 이용해 주세요.
              </p>
            </div>
          ) : isSurveyCompleted ? (
            <RecommendationSection semester={CURRENT_SEMESTER} />
          ) : (
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-xs">
              <h2 className="text-base font-bold text-slate-900">
                AI 추천 TOP 3 대기 중
              </h2>
              <p className="mt-2 text-sm text-slate-600">
                먼저 생활 습관 설문과 5대 영역 가중치(100%)를 저장해 주세요.
                저장 즉시 동일 성별·흡연 조건의 최적 룸메이트 TOP 3를
                분석해 드립니다.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
