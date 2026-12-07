import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ClipboardList,
  SlidersHorizontal,
} from "lucide-react";
import type { MatchingStatus } from "@/types/domain";

export interface SurveyDeadlineView {
  semester: string;
  formattedDate: string;
  daysRemaining: number;
  isExpired: boolean;
}

interface SurveyOnboardingBannerProps {
  userName: string;
  matchingStatus: MatchingStatus;
  deadline: SurveyDeadlineView;
  currentStep?: 1 | 2;
  showStartButton?: boolean;
}

export function SurveyOnboardingBanner({
  userName,
  matchingStatus,
  deadline,
  currentStep,
  showStartButton = false,
}: SurveyOnboardingBannerProps) {
  const isNewOnboarding = matchingStatus === "SURVEY_PENDING";

  const dDayBadge = deadline.isExpired
    ? "마감 기한 종료"
    : deadline.daysRemaining <= 0
      ? "오늘 마감"
      : `마감 D-${deadline.daysRemaining}`;

  return (
    <section className="overflow-hidden rounded-2xl border border-rose-200/80 bg-gradient-to-br from-slate-900 via-slate-900 to-rose-950 p-6 text-white shadow-sm">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-500/20 px-3 py-1 text-xs font-semibold text-rose-200 ring-1 ring-rose-400/30">
              {deadline.semester}학기 기숙사 룸메이트 매칭
            </span>
            <span
              className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold ${
                deadline.isExpired
                  ? "bg-slate-700 text-slate-200"
                  : deadline.daysRemaining <= 3
                    ? "bg-amber-400/20 text-amber-200 ring-1 ring-amber-400/40"
                    : "bg-emerald-500/20 text-emerald-200 ring-1 ring-emerald-400/30"
              }`}
            >
              <CalendarClock className="h-3.5 w-3.5" />
              {dDayBadge}
            </span>
          </div>

          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            {isNewOnboarding
              ? `${userName}님, 생활 습관 설문과 가중치 설정을 완료해 주세요`
              : `${userName}님의 생활 습관 설문 및 5대 영역 가중치 관리`}
          </h1>

          <p className="max-w-2xl text-sm leading-relaxed text-slate-300">
            {isNewOnboarding
              ? "설문 완료 기한 내에 성별·흡연 여부 확인과 5대 생활 습관 설문, 나만의 중요도(합계 100%) 설정을 마치면 AI 적합도 상위 TOP 3 룸메이트를 추천받을 수 있습니다."
              : "생활 패턴이나 중요하게 생각하는 기준이 바뀌었다면 언제든 수정할 수 있습니다. 저장 즉시 AI 매칭 적합도에 반영됩니다."}
          </p>

          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-rose-200/90">
            <CalendarClock className="h-3.5 w-3.5" />
            설문 완료 기한: <span className="font-semibold text-white">{deadline.formattedDate}</span>까지
          </p>
        </div>

        {showStartButton && (
          <div className="shrink-0">
            <Link
              href="/survey"
              className="inline-flex items-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-500"
            >
              설문 및 가중치 시작하기
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        )}
      </div>

      {currentStep && (
        <div className="mt-6 grid grid-cols-1 gap-3 border-t border-white/10 pt-5 sm:grid-cols-2">
          <div
            className={`flex items-center gap-3 rounded-xl px-4 py-3 transition ${
              currentStep === 1
                ? "bg-white/15 ring-1 ring-white/25"
                : "bg-white/5 text-slate-300"
            }`}
          >
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                currentStep === 2
                  ? "bg-emerald-500 text-white"
                  : "bg-rose-600 text-white"
              }`}
            >
              {currentStep === 2 ? (
                <CheckCircle2 className="h-5 w-5" />
              ) : (
                <ClipboardList className="h-5 w-5" />
              )}
            </div>
            <div>
              <p className="text-xs font-semibold text-rose-200">STEP 1</p>
              <p className="text-sm font-bold text-white">
                하드 필터 확인 & 생활 습관 설문
              </p>
            </div>
          </div>

          <div
            className={`flex items-center gap-3 rounded-xl px-4 py-3 transition ${
              currentStep === 2
                ? "bg-white/15 ring-1 ring-white/25"
                : "bg-white/5 text-slate-400"
            }`}
          >
            <div
              className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                currentStep === 2
                  ? "bg-rose-600 text-white"
                  : "bg-white/10 text-slate-300"
              }`}
            >
              <SlidersHorizontal className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-semibold text-rose-200">STEP 2</p>
              <p className="text-sm font-bold text-white">
                5대 영역 가중치(합계 100%) 설정
              </p>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
