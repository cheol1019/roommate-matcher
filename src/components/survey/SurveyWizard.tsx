"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import {
  DEFAULT_TRAIT_WEIGHTS,
  GENDER_LABELS,
  TRAIT_METADATA,
  TRAIT_ORDER,
  WEIGHT_TOTAL_PERCENT,
} from "@/lib/constants/domain";
import {
  calculateRawTraitScores,
  getWeightTotal,
  isWeightSumValid,
} from "@/lib/domain/scoring";
import type { SurveyQuestionRow } from "@/types/database";
import type {
  GenderType,
  MatchingStatus,
  TraitCategory,
  TraitWeights,
} from "@/types/domain";
import {
  SurveyOnboardingBanner,
  type SurveyDeadlineView,
} from "./SurveyOnboardingBanner";
import { TraitRadarPreview } from "./TraitRadarPreview";

const TRAIT_BAR_COLORS: Record<TraitCategory, string> = {
  sleep: "bg-indigo-500",
  clean: "bg-emerald-500",
  noise: "bg-rose-500",
  active: "bg-amber-500",
  temp: "bg-sky-500",
};

interface SurveyWizardProps {
  userName: string;
  matchingStatus: MatchingStatus;
  deadline: SurveyDeadlineView;
  questions: SurveyQuestionRow[];
  initialGender: GenderType;
  initialIsSmoker: boolean;
  initialAnswers: Record<string, number>;
  initialWeights: TraitWeights;
  initialBio: string;
}

export function SurveyWizard({
  userName,
  matchingStatus,
  deadline,
  questions,
  initialGender,
  initialIsSmoker,
  initialAnswers,
  initialWeights,
  initialBio,
}: SurveyWizardProps) {
  const router = useRouter();
  const [step, setStep] = useState<1 | 2>(1);

  const [gender, setGender] = useState<GenderType>(initialGender);
  const [isSmoker, setIsSmoker] = useState<boolean>(initialIsSmoker);
  const [answers, setAnswers] =
    useState<Record<string, number>>(initialAnswers);
  const [weights, setWeights] = useState<TraitWeights>(initialWeights);
  const [bio, setBio] = useState<string>(initialBio);

  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const answeredCount = useMemo(
    () =>
      questions.filter((q) => typeof answers[q.id] === "number").length,
    [questions, answers]
  );

  const allQuestionsAnswered =
    questions.length > 0 && answeredCount === questions.length;

  const { rawScores } = useMemo(
    () => calculateRawTraitScores(questions, answers),
    [questions, answers]
  );

  const totalWeight = getWeightTotal(weights);
  const weightValid = isWeightSumValid(weights);
  const weightDiff = WEIGHT_TOTAL_PERCENT - totalWeight;

  const handleSelectAnswer = (questionId: string, value: number) => {
    setAnswers((prev) => ({
      ...prev,
      [questionId]: value,
    }));
    setErrorMessage(null);
  };

  const handleWeightChange = (category: TraitCategory, rawValue: number) => {
    const clamped = Math.max(0, Math.min(100, Math.round(rawValue)));
    const column = TRAIT_METADATA[category].weightColumn;
    setWeights((prev) => ({
      ...prev,
      [column]: clamped,
    }));
    setErrorMessage(null);
  };

  const handleEqualizeWeights = () => {
    setWeights({ ...DEFAULT_TRAIT_WEIGHTS });
    setErrorMessage(null);
  };

  const handleProceedToStep2 = () => {
    if (!allQuestionsAnswered) {
      const missingCount = questions.length - answeredCount;
      setErrorMessage(
        `아직 응답하지 않은 설문 문항이 ${missingCount}개 있습니다. 모든 문항에 응답해 주세요.`
      );
      return;
    }
    setErrorMessage(null);
    setStep(2);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleSubmit = async () => {
    setErrorMessage(null);

    if (!allQuestionsAnswered) {
      setErrorMessage("모든 생활 습관 설문 문항에 응답해 주세요.");
      setStep(1);
      return;
    }

    if (!weightValid) {
      setErrorMessage(
        `5대 영역 가중치(%) 합계가 반드시 100%여야 합니다. (현재 합계: ${totalWeight}%)`
      );
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch("/api/survey", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          gender,
          isSmoker,
          answers,
          weights,
          bio: bio.trim(),
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setErrorMessage(
          data.message ?? "설문 및 가중치 저장 중 오류가 발생했습니다."
        );
        return;
      }

      router.push(data.redirectTo ?? "/dashboard");
      router.refresh();
    } catch {
      setErrorMessage(
        "네트워크 오류가 발생했습니다. 연결 상태를 확인한 뒤 다시 시도해 주세요."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <SurveyOnboardingBanner
        userName={userName}
        matchingStatus={matchingStatus}
        deadline={deadline}
        currentStep={step}
      />

      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {step === 1 ? (
        <div className="space-y-6">
          {/* 1. 하드 필터 확인 카드 */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                <ShieldCheck className="h-5 w-5" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  1. 필수 매칭 조건 (하드 필터) 확인
                </h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  성별과 흡연 여부가 정확히 일치하는 재학생만 AI 룸메이트 추천
                  후보에 포함됩니다.
                </p>
              </div>
            </div>

            <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs font-semibold text-slate-700">
                  성별 <span className="text-rose-600">*</span>
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {(["MALE", "FEMALE"] as const).map((option) => (
                    <button
                      key={option}
                      type="button"
                      onClick={() => setGender(option)}
                      className={`rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition ${
                        gender === option
                          ? "border-rose-600 bg-rose-600 text-white shadow-xs"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {GENDER_LABELS[option]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4">
                <p className="text-xs font-semibold text-slate-700">
                  흡연 여부 <span className="text-rose-600">*</span>
                </p>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {[
                    { value: false, label: "비흡연" },
                    { value: true, label: "흡연" },
                  ].map((option) => (
                    <button
                      key={String(option.value)}
                      type="button"
                      onClick={() => setIsSmoker(option.value)}
                      className={`rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition ${
                        isSmoker === option.value
                          ? "border-rose-600 bg-rose-600 text-white shadow-xs"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      {option.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* 2. 5대 영역 생활 습관 설문 문항 */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  2. 5대 영역 생활 습관 설문
                </h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  평소 기숙사 생활 패턴과 가장 가까운 항목을 선택해 주세요.
                </p>
              </div>
              <div className="flex items-center gap-2 rounded-full bg-slate-100 px-3.5 py-1.5 text-xs font-semibold text-slate-700">
                <span>응답 현황</span>
                <span
                  className={
                    allQuestionsAnswered ? "text-emerald-600" : "text-rose-600"
                  }
                >
                  {answeredCount} / {questions.length} 문항
                </span>
              </div>
            </div>

            {questions.length === 0 ? (
              <div className="mt-6 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center">
                <p className="text-sm font-semibold text-slate-800">
                  등록된 활성 설문 문항이 없습니다.
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Supabase SQL Editor에서 <code>supabase/schema.sql</code>을
                  실행하여 기본 설문 문항 시드를 생성해 주세요.
                </p>
              </div>
            ) : (
              <div className="mt-6 space-y-5">
                {questions.map((question, index) => {
                  const selected = answers[question.id];
                  const meta = TRAIT_METADATA[question.category];
                  return (
                    <div
                      key={question.id}
                      className={`rounded-2xl border p-5 transition ${
                        typeof selected === "number"
                          ? "border-slate-200 bg-white"
                          : "border-slate-200 bg-slate-50/40"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2">
                            <span className="inline-flex items-center rounded-md bg-rose-50 px-2 py-0.5 text-xs font-semibold text-rose-700 ring-1 ring-rose-200/70">
                              {meta.label}
                            </span>
                            <span className="text-xs font-medium text-slate-400">
                              Q{index + 1}
                            </span>
                          </div>
                          <h3 className="text-base font-bold text-slate-900">
                            {question.question_text}
                          </h3>
                          {question.description && (
                            <p className="text-xs text-slate-500">
                              {question.description}
                            </p>
                          )}
                        </div>
                        {typeof selected === "number" && (
                          <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600">
                            <CheckCircle2 className="h-4 w-4" />
                            선택 완료
                          </span>
                        )}
                      </div>

                      <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                        {question.options.map((option) => {
                          const isChosen = selected === option.value;
                          return (
                            <button
                              key={option.value}
                              type="button"
                              onClick={() =>
                                handleSelectAnswer(question.id, option.value)
                              }
                              className={`flex flex-col justify-between rounded-xl border p-3 text-left transition ${
                                isChosen
                                  ? "border-rose-600 bg-rose-50 text-rose-900 ring-2 ring-rose-600/20"
                                  : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
                              }`}
                            >
                              <span className="text-xs font-semibold leading-snug">
                                {option.label}
                              </span>
                              <span
                                className={`mt-2 text-[11px] font-medium ${
                                  isChosen ? "text-rose-600" : "text-slate-400"
                                }`}
                              >
                                {option.score}점 기준
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="mt-6 flex flex-col items-stretch justify-between gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center">
              <p className="text-xs text-slate-500">
                {allQuestionsAnswered
                  ? "모든 문항 응답이 완료되었습니다. 다음 단계에서 나만의 가중치(100%)를 설정해 주세요."
                  : `모든 문항(${questions.length}개)에 응답해야 다음 단계로 이동할 수 있습니다.`}
              </p>
              <button
                type="button"
                onClick={handleProceedToStep2}
                disabled={!allQuestionsAnswered}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                다음 단계: 5대 영역 가중치 설정
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* 좌측: 5대 영역 가중치 슬라이더 (%) */}
          <section className="space-y-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-lg font-bold text-slate-900">
                  나만의 중요도(가중치) 설정
                </h2>
                <p className="mt-0.5 text-sm text-slate-600">
                  룸메이트 선택 시 중요하게 생각하는 영역의 비중(%)을 조절해
                  주세요. 합계는 반드시 <strong>100%</strong>여야 합니다.
                </p>
              </div>
              <button
                type="button"
                onClick={handleEqualizeWeights}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                균등 배분 (각 20%)
              </button>
            </div>

            {/* 실시간 합계 100% 상태 바 */}
            <div
              className={`rounded-xl border p-4 ${
                weightValid
                  ? "border-emerald-200 bg-emerald-50/70"
                  : "border-rose-200 bg-rose-50/80"
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {weightValid ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  ) : (
                    <AlertCircle className="h-5 w-5 text-rose-600" />
                  )}
                  <span
                    className={`text-sm font-bold ${
                      weightValid ? "text-emerald-800" : "text-rose-800"
                    }`}
                  >
                    현재 가중치 합계: {totalWeight}% / 100%
                  </span>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    weightValid
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-rose-100 text-rose-700"
                  }`}
                >
                  {weightValid
                    ? "저장 가능"
                    : weightDiff > 0
                      ? `${weightDiff}% 부족`
                      : `${Math.abs(weightDiff)}% 초과`}
                </span>
              </div>

              {/* 5대 영역 비율 누적 막대 */}
              <div className="mt-3 flex h-3 w-full overflow-hidden rounded-full bg-white/80 ring-1 ring-slate-200">
                {TRAIT_ORDER.map((category) => {
                  const value = weights[TRAIT_METADATA[category].weightColumn];
                  const widthPercent =
                    totalWeight > 100
                      ? (value / totalWeight) * 100
                      : value;
                  return (
                    <div
                      key={category}
                      style={{ width: `${widthPercent}%` }}
                      className={`${TRAIT_BAR_COLORS[category]} transition-all duration-150`}
                      title={`${TRAIT_METADATA[category].label}: ${value}%`}
                    />
                  );
                })}
              </div>
            </div>

            {/* 5대 영역 슬라이더 목록 */}
            <div className="space-y-4">
              {TRAIT_ORDER.map((category) => {
                const meta = TRAIT_METADATA[category];
                const currentVal = weights[meta.weightColumn];
                return (
                  <div
                    key={category}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span
                          className={`h-2.5 w-2.5 rounded-full ${TRAIT_BAR_COLORS[category]}`}
                        />
                        <label
                          htmlFor={`weight-slider-${category}`}
                          className="text-sm font-bold text-slate-900"
                        >
                          {meta.label}
                        </label>
                        <span className="text-xs text-slate-500">
                          {meta.description}
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            handleWeightChange(category, currentVal - 5)
                          }
                          disabled={currentVal <= 0}
                          className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                        >
                          -5%
                        </button>
                        <div className="relative flex items-center">
                          <input
                            type="number"
                            min={0}
                            max={100}
                            value={currentVal}
                            aria-label={`${meta.label} 가중치(%)`}
                            onChange={(e) =>
                              handleWeightChange(
                                category,
                                Number(e.target.value || 0)
                              )
                            }
                            className="w-16 rounded-md border border-slate-300 bg-white py-1 pr-5 pl-2 text-right text-sm font-bold text-slate-900 focus:border-rose-600 focus:outline-none"
                          />
                          <span className="pointer-events-none absolute right-2 text-xs font-semibold text-slate-500">
                            %
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleWeightChange(category, currentVal + 5)
                          }
                          disabled={currentVal >= 100}
                          className="rounded-md border border-slate-300 bg-white px-2 py-0.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                        >
                          +5%
                        </button>
                      </div>
                    </div>

                    <input
                      id={`weight-slider-${category}`}
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={currentVal}
                      onChange={(e) =>
                        handleWeightChange(category, Number(e.target.value))
                      }
                      className="mt-3 h-2 w-full cursor-pointer appearance-none rounded-lg bg-slate-200 accent-rose-600"
                    />
                  </div>
                );
              })}
            </div>

            {/* 한 줄 자기소개 (선택) */}
            <div className="space-y-1.5 pt-2">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="student-bio"
                  className="text-sm font-semibold text-slate-800"
                >
                  룸메이트에게 전하는 한 줄 소개 (선택)
                </label>
                <span className="text-xs text-slate-400">
                  {bio.length} / 200자
                </span>
              </div>
              <textarea
                id="student-bio"
                rows={3}
                maxLength={200}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="예: 평일엔 12시 전에 자고 이어폰을 꼭 사용합니다. 서로 배려하며 깔끔하게 지낼 룸메이트를 찾아요!"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/20"
              />
            </div>

            {/* 하단 버튼 */}
            <div className="flex flex-col-reverse items-stretch justify-between gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:items-center">
              <button
                type="button"
                onClick={() => {
                  setStep(1);
                  setErrorMessage(null);
                }}
                disabled={submitting}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
              >
                <ArrowLeft className="h-4 w-4" />
                이전 단계 (설문 수정)
              </button>

              <button
                type="button"
                onClick={handleSubmit}
                disabled={!weightValid || submitting}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-rose-600 px-6 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {submitting
                  ? "저장 중..."
                  : !weightValid
                    ? `가중치 합계 100% 필요 (현재 ${totalWeight}%)`
                    : "저장하고 매칭 대시보드로 이동"}
              </button>
            </div>
          </section>

          {/* 우측: 레이더 차트 미리보기 & 하드 필터 요약 */}
          <aside className="space-y-5 lg:col-span-5">
            <TraitRadarPreview rawScores={rawScores} weights={weights} />

            <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs">
              <h3 className="text-sm font-bold text-slate-900">
                확인된 하드 필터 조건
              </h3>
              <div className="mt-3 grid grid-cols-2 gap-2.5">
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">성별</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {GENDER_LABELS[gender]}
                  </p>
                </div>
                <div className="rounded-xl bg-slate-50 p-3">
                  <p className="text-xs text-slate-500">흡연 여부</p>
                  <p className="mt-0.5 text-sm font-bold text-slate-900">
                    {isSmoker ? "흡연" : "비흡연"}
                  </p>
                </div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-slate-500">
                직전 학기 룸메이트 평점이 있는 재학생은 저장 시{" "}
                <strong>설문 원점수 70% + 직전 학기 평점 30%</strong> 공식이
                자동으로 적용됩니다.
              </p>
            </div>
          </aside>
        </div>
      )}
    </div>
  );
}
