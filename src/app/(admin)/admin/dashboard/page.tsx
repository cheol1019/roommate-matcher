import type { Metadata } from "next";
import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  MessageSquareWarning,
  Percent,
  UserCheck,
  Users,
  UserX,
} from "lucide-react";
import {
  CURRENT_SEMESTER,
  TRAIT_METADATA,
  TRAIT_ORDER,
} from "@/lib/constants/domain";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import {
  AdminDashboardCharts,
  type StatusDistributionDatum,
  type WeightAverageDatum,
} from "@/components/admin/AdminDashboardCharts";
import { AdminResetControls } from "@/components/admin/AdminResetControls";
import type {
  MatchResultRow,
  UserFeedbackRow,
  UserRow,
  UserWeightRow,
} from "@/types/database";
import type { TraitCategory } from "@/types/domain";

export const metadata: Metadata = {
  title: "관리자 통계 대시보드 | 동서대 Roommate Matcher",
};

export const dynamic = "force-dynamic";

const TRAIT_CHART_COLORS: Record<TraitCategory, string> = {
  sleep: "#6366f1",
  clean: "#10b981",
  noise: "#e11d48",
  active: "#f59e0b",
  temp: "#0ea5e9",
};

export default async function AdminDashboardPage() {
  if (!hasSupabaseEnv()) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        Supabase 환경변수가 설정되지 않았습니다. <code>.env.local</code> 파일을
        확인해 주세요.
      </div>
    );
  }

  const supabase = await createSupabaseServerClient();
  const db = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createSupabaseAdminClient()
    : supabase;

  const [
    { data: studentRows },
    { data: weightRows },
    { data: matchRows },
    { data: openFeedbackRows },
  ] = await Promise.all([
    db
      .from("users")
      .select("id, gender, is_smoker, matching_status, email_verified, is_active")
      .eq("role", "STUDENT")
      .returns<
        Pick<
          UserRow,
          | "id"
          | "gender"
          | "is_smoker"
          | "matching_status"
          | "email_verified"
          | "is_active"
        >[]
      >(),
    db
      .from("user_weights")
      .select(
        "sleep_weight, clean_weight, noise_weight, active_weight, temp_weight"
      )
      .returns<
        Pick<
          UserWeightRow,
          | "sleep_weight"
          | "clean_weight"
          | "noise_weight"
          | "active_weight"
          | "temp_weight"
        >[]
      >(),
    db
      .from("match_results")
      .select("id, user_a_id, user_b_id, match_type")
      .eq("semester", CURRENT_SEMESTER)
      .returns<
        Pick<MatchResultRow, "id" | "user_a_id" | "user_b_id" | "match_type">[]
      >(),
    db
      .from("user_feedbacks")
      .select("id, status")
      .neq("status", "RESOLVED")
      .returns<Pick<UserFeedbackRow, "id" | "status">[]>(),
  ]);

  const activeStudents = (studentRows ?? []).filter((s) => s.is_active);
  const totalApplicants = activeStudents.length;
  const verifiedCount = activeStudents.filter((s) => s.email_verified).length;

  const matchedIds = new Set<string>();
  (matchRows ?? []).forEach((m) => {
    matchedIds.add(m.user_a_id);
    matchedIds.add(m.user_b_id);
  });

  const matchedCount = activeStudents.filter(
    (s) => s.matching_status === "MATCHED" || matchedIds.has(s.id)
  ).length;
  const unmatchedCount = Math.max(0, totalApplicants - matchedCount);
  const matchingRate =
    totalApplicants > 0
      ? Math.round((matchedCount / totalApplicants) * 1000) / 10
      : 0;

  const surveyPendingCount = activeStudents.filter(
    (s) => s.matching_status === "SURVEY_PENDING" && !matchedIds.has(s.id)
  ).length;
  const readyCount = activeStudents.filter(
    (s) => s.matching_status === "MATCHING_READY" && !matchedIds.has(s.id)
  ).length;
  const requestPendingCount = activeStudents.filter(
    (s) => s.matching_status === "REQUEST_PENDING" && !matchedIds.has(s.id)
  ).length;

  const weights = weightRows ?? [];
  const weightSampleCount = weights.length;

  const weightAverages: WeightAverageDatum[] = TRAIT_ORDER.map((category) => {
    const meta = TRAIT_METADATA[category];
    const avg =
      weightSampleCount > 0
        ? Math.round(
            (weights.reduce((sum, row) => sum + Number(row[meta.weightColumn]), 0) /
              weightSampleCount) *
              10
          ) / 10
        : 20;
    return {
      key: category,
      label: meta.label,
      average: avg,
      color: TRAIT_CHART_COLORS[category],
    };
  });

  const statusDistribution: StatusDistributionDatum[] = [
    {
      key: "MATCHED",
      label: "매칭 확정",
      count: matchedCount,
      color: "#10b981",
    },
    {
      key: "REQUEST_PENDING",
      label: "신청 진행중",
      count: requestPendingCount,
      color: "#f59e0b",
    },
    {
      key: "MATCHING_READY",
      label: "매칭 대기",
      count: readyCount,
      color: "#0ea5e9",
    },
    {
      key: "SURVEY_PENDING",
      label: "설문 미완료",
      count: surveyPendingCount,
      color: "#94a3b8",
    },
  ];

  // 하드 필터 4그룹 분포
  const hardFilterGroups = [
    { label: "남성 · 비흡연", gender: "MALE" as const, isSmoker: false },
    { label: "남성 · 흡연", gender: "MALE" as const, isSmoker: true },
    { label: "여성 · 비흡연", gender: "FEMALE" as const, isSmoker: false },
    { label: "여성 · 흡연", gender: "FEMALE" as const, isSmoker: true },
  ].map((group) => {
    const groupUsers = activeStudents.filter(
      (s) => s.gender === group.gender && s.is_smoker === group.isSmoker
    );
    const groupMatched = groupUsers.filter(
      (s) => s.matching_status === "MATCHED" || matchedIds.has(s.id)
    ).length;
    return {
      ...group,
      total: groupUsers.length,
      matched: groupMatched,
      unmatched: groupUsers.length - groupMatched,
    };
  });

  const openFeedbackCount = (openFeedbackRows ?? []).length;
  const batchAssignedPairs = (matchRows ?? []).filter(
    (m) => m.match_type === "ADMIN_BATCH"
  ).length;

  return (
    <div className="space-y-6">
      {/* 헤더 */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-rose-600">
            {CURRENT_SEMESTER}학기 기숙사 매칭 현황
          </p>
          <h1 className="mt-0.5 text-2xl font-bold text-slate-900">
            관리자 통계 대시보드
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <AdminResetControls semester={CURRENT_SEMESTER} />
          <Link
            href="/admin/matching"
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white shadow-xs transition hover:bg-rose-700"
          >
            미매칭자 일괄 배정
            <ArrowRight className="h-4 w-4" />
          </Link>
          <Link
            href="/admin/feedbacks"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
          >
            <MessageSquareWarning className="h-4 w-4 text-amber-600" />
            미처리 제보 {openFeedbackCount}건
          </Link>
        </div>
      </div>

      {/* 핵심 KPI 카드 4종 */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              총 신청자 (활성 재학생)
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
              <Users className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-slate-900">
            {totalApplicants}
            <span className="ml-1 text-sm font-semibold text-slate-500">명</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            웹메일 인증 완료 {verifiedCount}명
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              매칭 완료 인원
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <UserCheck className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-emerald-600">
            {matchedCount}
            <span className="ml-1 text-sm font-semibold text-slate-500">명</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            확정 {(matchRows ?? []).length}쌍 (일괄 배정 {batchAssignedPairs}쌍)
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              미매칭 인원
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
              <UserX className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-amber-600">
            {unmatchedCount}
            <span className="ml-1 text-sm font-semibold text-slate-500">명</span>
          </p>
          <p className="mt-1.5 text-xs text-slate-500">
            배정 가능 {readyCount + requestPendingCount}명 · 설문 미완료{" "}
            {surveyPendingCount}명
          </p>
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500">
              전체 매칭률
            </span>
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <Percent className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 text-3xl font-extrabold text-rose-600">
            {matchingRate.toFixed(1)}
            <span className="ml-0.5 text-base font-bold">%</span>
          </p>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              style={{ width: `${Math.min(100, matchingRate)}%` }}
              className="h-full rounded-full bg-rose-600"
            />
          </div>
        </div>
      </section>

      {/* Recharts 통계 차트 */}
      <AdminDashboardCharts
        weightAverages={weightAverages}
        weightSampleCount={weightSampleCount}
        statusDistribution={statusDistribution}
      />

      {/* 하드 필터 그룹별 현황 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-slate-900">
              하드 필터(성별 · 흡연 여부) 그룹별 매칭 현황
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              일괄 배정은 아래 4개 하드 필터 그룹 내부에서만 1:1 매칭을
              수행합니다.
            </p>
          </div>
          <Link
            href="/admin/matching"
            className="text-xs font-semibold text-rose-600 hover:underline"
          >
            일괄 배정 이동 →
          </Link>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {hardFilterGroups.map((group) => (
            <div
              key={group.label}
              className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
            >
              <p className="text-sm font-bold text-slate-900">{group.label}</p>
              <div className="mt-2 flex items-baseline justify-between text-xs">
                <span className="text-slate-500">전체 {group.total}명</span>
                <span className="inline-flex items-center gap-1 font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  확정 {group.matched}명
                </span>
              </div>
              <p className="mt-1 text-xs font-semibold text-amber-700">
                미매칭 {group.unmatched}명
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
