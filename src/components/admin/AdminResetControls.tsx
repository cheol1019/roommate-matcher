"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  DatabaseBackup,
  Loader2,
  RotateCcw,
  Trash2,
  X,
} from "lucide-react";

type ResetMode = "DEMO_RESEED" | "FULL_RESET";

interface AdminResetControlsProps {
  semester: string;
}

export function AdminResetControls({ semester }: AdminResetControlsProps) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState<ResetMode>("DEMO_RESEED");
  const [confirmedCheck, setConfirmedCheck] = useState(false);
  const [loading, setLoading] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [toast, setToast] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const openModal = () => {
    setMode("DEMO_RESEED");
    setConfirmedCheck(false);
    setModalError(null);
    setOpen(true);
  };

  const closeModal = () => {
    if (loading) return;
    setOpen(false);
  };

  const handleExecuteReset = async () => {
    if (!confirmedCheck || loading) return;
    setLoading(true);
    setModalError(null);

    try {
      const res = await fetch("/api/admin/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode }),
      });
      const data = await res.json();

      if (!res.ok) {
        setModalError(
          data.message ?? "초기화 처리 중 오류가 발생했습니다."
        );
        return;
      }

      setOpen(false);
      setToast({
        type: "success",
        text: data.message ?? "초기화가 완료되었습니다.",
      });
      router.refresh();
    } catch {
      setModalError(
        "네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={openModal}
        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-slate-800 shadow-2xs transition hover:border-rose-300 hover:bg-rose-50/60 hover:text-rose-700"
      >
        <RotateCcw className="h-4 w-4 text-rose-600" />
        시연 · 학기 초기화
      </button>

      {/* 완료 / 오류 토스트 알림 */}
      {toast && (
        <div
          role="status"
          className="fixed right-5 bottom-5 z-50 w-[min(420px,calc(100vw-2.5rem))] rounded-2xl border border-emerald-200 bg-white p-4 shadow-xl ring-1 ring-slate-900/5"
        >
          <div className="flex items-start gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-emerald-700">
                초기화 완료 · 대시보드 갱신됨
              </p>
              <p className="mt-1 text-xs leading-relaxed text-slate-700">
                {toast.text}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setToast(null)}
              aria-label="알림 닫기"
              className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* 확인 모달 */}
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/55 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
                  <AlertTriangle className="h-5 w-5" />
                </span>
                <div>
                  <h2 className="text-lg font-bold text-slate-900">
                    정말 초기화하시겠습니까?
                  </h2>
                  <p className="text-xs text-slate-500">
                    {semester}학기 매칭 데이터를 선택하신 모드로 초기화합니다.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={loading}
                aria-label="닫기"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600 disabled:opacity-40"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {modalError && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{modalError}</span>
              </div>
            )}

            {/* 초기화 모드 선택 */}
            <div className="mt-5 space-y-3">
              <button
                type="button"
                onClick={() => {
                  setMode("DEMO_RESEED");
                  setConfirmedCheck(false);
                }}
                className={`w-full rounded-2xl border p-4 text-left transition ${
                  mode === "DEMO_RESEED"
                    ? "border-rose-600 bg-rose-50/60 ring-2 ring-rose-600/20"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <DatabaseBackup className="h-4 w-4 text-rose-600" />
                    시연용 데모 데이터 복구 (DEMO_RESEED)
                  </span>
                  <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[11px] font-bold text-white">
                    시연 추천
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  현재 학기 매칭·신청을 정리한 뒤 <code>student1~8</code>의
                  설문·가중치(100%)·성향 프로필, <code>student2</code> 직전 학기
                  리뷰 2건, <code>student3 → student1</code> 대기 신청 1건,
                  피드백 2건을 즉시 복구합니다.
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode("FULL_RESET");
                  setConfirmedCheck(false);
                }}
                className={`w-full rounded-2xl border p-4 text-left transition ${
                  mode === "FULL_RESET"
                    ? "border-amber-600 bg-amber-50/70 ring-2 ring-amber-600/20"
                    : "border-slate-200 bg-white hover:bg-slate-50"
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-900">
                    <Trash2 className="h-4 w-4 text-amber-600" />
                    학기 완전 초기화 (FULL_RESET)
                  </span>
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-bold text-amber-800">
                    전체 비우기
                  </span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
                  현재 학기(<code>{semester}</code>)의 신청·확정 매칭·설문
                  응답·가중치·프로필을 모두 삭제하고 전체 학생을{" "}
                  <strong>설문 미완료(SURVEY_PENDING)</strong>로 되돌립니다.
                  (학생 계정, 웹메일 인증, 설문 문항, 직전 학기 리뷰는 유지)
                </p>
              </button>
            </div>

            {/* 오클릭 방지 안전 확인 체크박스 */}
            <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-slate-50 p-3.5 text-xs text-slate-700">
              <input
                type="checkbox"
                checked={confirmedCheck}
                onChange={(e) => setConfirmedCheck(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-300 accent-rose-600"
              />
              <span>
                현재 학기(<strong>{semester}</strong>)의 진행 중인 매칭·신청
                데이터가 초기화됨을 확인했으며,{" "}
                <strong>
                  {mode === "DEMO_RESEED"
                    ? "시연용 데모 데이터 복구"
                    : "학기 완전 초기화"}
                </strong>
                를 실행합니다.
              </span>
            </label>

            <div className="mt-5 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={closeModal}
                disabled={loading}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleExecuteReset}
                disabled={!confirmedCheck || loading}
                className={`inline-flex items-center gap-1.5 rounded-xl px-5 py-2 text-sm font-semibold text-white shadow-xs transition disabled:cursor-not-allowed disabled:bg-slate-300 ${
                  mode === "DEMO_RESEED"
                    ? "bg-rose-600 hover:bg-rose-700"
                    : "bg-amber-600 hover:bg-amber-700"
                }`}
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {loading
                  ? "초기화 실행 중..."
                  : mode === "DEMO_RESEED"
                    ? "데모 데이터 복구 실행"
                    : "학기 완전 초기화 실행"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
