"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Inbox,
  Loader2,
  Send,
  X,
} from "lucide-react";
import type { PairRequestState } from "@/lib/domain/matching";
import { cn } from "@/lib/utils";

interface MatchRequestButtonProps {
  targetId: string;
  targetName: string;
  initialState: PairRequestState;
  disabled?: boolean;
  disabledReason?: string;
  inlineForm?: boolean;
  className?: string;
  onRequested?: () => void;
}

export function MatchRequestButton({
  targetId,
  targetName,
  initialState,
  disabled = false,
  disabledReason,
  inlineForm = false,
  className,
  onRequested,
}: MatchRequestButtonProps) {
  const router = useRouter();
  const [state, setState] = useState<PairRequestState>(initialState);
  const [modalOpen, setModalOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const sendRequest = async () => {
    setSubmitting(true);
    setErrorMessage(null);
    setSuccessMessage(null);

    try {
      const response = await fetch("/api/match/requests", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          receiverId: targetId,
          message: message.trim(),
        }),
      });
      const data = await response.json();

      if (!response.ok) {
        setErrorMessage(
          data.message ?? "매칭 신청을 보내는 중 오류가 발생했습니다."
        );
        return;
      }

      setState("SENT_PENDING");
      setSuccessMessage(
        data.message ?? `${targetName}님에게 매칭 신청을 보냈습니다.`
      );
      setModalOpen(false);
      onRequested?.();
      router.refresh();
    } catch {
      setErrorMessage(
        "네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (state === "SENT_PENDING") {
    return (
      <div className={cn("space-y-2", className)}>
        <button
          type="button"
          disabled
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-sm font-semibold text-amber-800"
        >
          <Clock className="h-4 w-4" />
          신청 대기중
        </button>
        {successMessage && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-emerald-700">
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
            {successMessage}
          </p>
        )}
      </div>
    );
  }

  if (state === "RECEIVED_PENDING") {
    return (
      <Link
        href="/requests"
        className={cn(
          "inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700",
          className
        )}
      >
        <Inbox className="h-4 w-4" />
        받은 신청 수락/확인
      </Link>
    );
  }

  if (disabled) {
    return (
      <div className={cn("space-y-1.5", className)}>
        <button
          type="button"
          disabled
          className="inline-flex w-full cursor-not-allowed items-center justify-center gap-1.5 rounded-xl bg-slate-200 px-4 py-2.5 text-sm font-semibold text-slate-500"
        >
          <Send className="h-4 w-4" />
          매칭 신청 불가
        </button>
        {disabledReason && (
          <p className="text-xs text-slate-500">{disabledReason}</p>
        )}
      </div>
    );
  }

  if (inlineForm) {
    return (
      <div className={cn("space-y-3", className)}>
        {errorMessage && (
          <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
        )}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between">
            <label
              htmlFor={`match-msg-${targetId}`}
              className="text-xs font-semibold text-slate-700"
            >
              상대방에게 전할 인사말 (선택)
            </label>
            <span className="text-[11px] text-slate-400">
              {message.length} / 200자
            </span>
          </div>
          <textarea
            id={`match-msg-${targetId}`}
            rows={3}
            maxLength={200}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={`안녕하세요 ${targetName}님! 생활 패턴이 잘 맞는 것 같아 룸메이트 매칭을 신청합니다.`}
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/20"
          />
        </div>
        <button
          type="button"
          onClick={sendRequest}
          disabled={submitting}
          className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
        >
          {submitting ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
          {submitting ? "매칭 신청 전송 중..." : `${targetName}님께 매칭 신청하기`}
        </button>
      </div>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => {
          setErrorMessage(null);
          setModalOpen(true);
        }}
        className={cn(
          "inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-rose-700",
          className
        )}
      >
        <Send className="h-4 w-4" />
        매칭 신청
      </button>

      {modalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-md rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-lg font-bold text-slate-900">
                  {targetName}님께 매칭 신청
                </h3>
                <p className="mt-1 text-xs text-slate-500">
                  상대방이 신청을 수락하면 이번 학기 룸메이트 매칭이 확정됩니다.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                aria-label="닫기"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {errorMessage && (
              <div className="mt-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                <span>{errorMessage}</span>
              </div>
            )}

            <div className="mt-4 space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor={`modal-msg-${targetId}`}
                  className="text-xs font-semibold text-slate-700"
                >
                  간단한 인사말 (선택)
                </label>
                <span className="text-[11px] text-slate-400">
                  {message.length} / 200자
                </span>
              </div>
              <textarea
                id={`modal-msg-${targetId}`}
                rows={3}
                maxLength={200}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="생활 패턴이나 간단한 자기소개를 남겨 보세요."
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/20"
              />
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                disabled={submitting}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
              >
                취소
              </button>
              <button
                type="button"
                onClick={sendRequest}
                disabled={submitting}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
                {submitting ? "전송 중..." : "신청 보내기"}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
