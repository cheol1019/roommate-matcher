"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock,
  Inbox,
  Loader2,
  Radar,
  Send,
  X,
} from "lucide-react";
import {
  GENDER_LABELS,
  MATCH_REQUEST_STATUS_LABELS,
} from "@/lib/constants/domain";
import type {
  GenderType,
  MatchRequestStatus,
  MatchingStatus,
} from "@/types/domain";

export interface MatchRequestItemView {
  id: string;
  semester: string;
  direction: "SENT" | "RECEIVED";
  status: MatchRequestStatus;
  compatibilityScore: number | null;
  message: string | null;
  createdAt: string;
  respondedAt: string | null;
  counterpart: {
    id: string;
    name: string;
    department: string | null;
    studentYear: string | null;
    gender: GenderType | null;
    isSmoker: boolean;
    matchingStatus: MatchingStatus;
  };
}

interface RequestsClientProps {
  semester: string;
  myMatchingStatus: MatchingStatus;
  initialReceived: MatchRequestItemView[];
  initialSent: MatchRequestItemView[];
}

function getStatusBadgeClass(status: MatchRequestStatus) {
  switch (status) {
    case "PENDING":
      return "bg-amber-50 text-amber-800 ring-amber-200";
    case "ACCEPTED":
      return "bg-emerald-50 text-emerald-700 ring-emerald-200";
    case "REJECTED":
      return "bg-rose-50 text-rose-700 ring-rose-200";
    case "CANCELED":
      return "bg-slate-100 text-slate-600 ring-slate-200";
  }
}

export function RequestsClient({
  semester,
  myMatchingStatus,
  initialReceived,
  initialSent,
}: RequestsClientProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<"RECEIVED" | "SENT">("RECEIVED");
  const [received, setReceived] =
    useState<MatchRequestItemView[]>(initialReceived);
  const [sent, setSent] = useState<MatchRequestItemView[]>(initialSent);
  const [status, setStatus] = useState<MatchingStatus>(myMatchingStatus);

  const [processingId, setProcessingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const pendingReceivedCount = received.filter(
    (r) => r.status === "PENDING"
  ).length;
  const pendingSentCount = sent.filter((r) => r.status === "PENDING").length;

  const refreshFromServer = async () => {
    const res = await fetch("/api/match/requests", { cache: "no-store" });
    if (res.ok) {
      const data = await res.json();
      setReceived(data.received ?? []);
      setSent(data.sent ?? []);
    }
  };

  const handleAction = async (
    requestId: string,
    action: "ACCEPT" | "REJECT" | "CANCEL",
    counterpartName: string
  ) => {
    if (action === "ACCEPT") {
      const confirmed = window.confirm(
        `${counterpartName}님의 매칭 신청을 수락하시겠습니까?\n수락 즉시 ${semester}학기 룸메이트가 최종 확정되며, 나머지 대기 신청은 모두 자동 취소됩니다.`
      );
      if (!confirmed) return;
    }

    setProcessingId(requestId);
    setFeedback(null);

    try {
      const res = await fetch(`/api/match/requests/${requestId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();

      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.message ?? "요청 처리 중 오류가 발생했습니다.",
        });
        return;
      }

      if (action === "ACCEPT") {
        setStatus("MATCHED");
      }

      setFeedback({
        type: "success",
        text: data.message ?? "요청이 처리되었습니다.",
      });
      await refreshFromServer();
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
      });
    } finally {
      setProcessingId(null);
    }
  };

  const list = activeTab === "RECEIVED" ? received : sent;

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-rose-600">
              {semester}학기 매칭 신청 관리
            </p>
            <h1 className="mt-1 text-2xl font-bold text-slate-900">
              매칭 신청 현황
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              받은 신청을 수락하면 룸메이트가 최종 확정되며(학기당 1인 1건),
              본인과 상대방의 나머지 대기 신청은 자동 취소됩니다.
            </p>
          </div>
          {status === "MATCHED" && (
            <Link
              href="/dashboard"
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-700"
            >
              <CheckCircle2 className="h-4 w-4" />
              확정된 룸메이트 보기
            </Link>
          )}
        </div>

        {/* 탭 전환 */}
        <div className="mt-6 grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => setActiveTab("RECEIVED")}
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === "RECEIVED"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Inbox className="h-4 w-4" />
            받은 신청
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                pendingReceivedCount > 0
                  ? "bg-rose-600 text-white"
                  : "bg-slate-200 text-slate-600"
              }`}
            >
              대기 {pendingReceivedCount}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("SENT")}
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition ${
              activeTab === "SENT"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            <Send className="h-4 w-4" />
            보낸 신청
            <span
              className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                pendingSentCount > 0
                  ? "bg-slate-900 text-white"
                  : "bg-slate-200 text-slate-600"
              }`}
            >
              대기 {pendingSentCount}
            </span>
          </button>
        </div>
      </section>

      {feedback && (
        <div
          role="alert"
          className={`flex items-start gap-2.5 rounded-xl border p-4 text-sm ${
            feedback.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {list.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <Clock className="mx-auto h-8 w-8 text-slate-300" />
          <h2 className="mt-3 text-base font-bold text-slate-900">
            {activeTab === "RECEIVED"
              ? "아직 받은 매칭 신청이 없습니다"
              : "아직 보낸 매칭 신청이 없습니다"}
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            {activeTab === "RECEIVED"
              ? "다른 재학생이 회원님께 룸메이트 매칭을 신청하면 여기에 표시됩니다."
              : "대시보드의 AI 추천 TOP 3에서 잘 맞는 룸메이트에게 신청을 보내 보세요."}
          </p>
          <Link
            href="/dashboard"
            className="mt-5 inline-flex items-center rounded-xl bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-700"
          >
            대시보드에서 추천 후보 보기
          </Link>
        </div>
      ) : (
        <div className="space-y-4">
          {list.map((item) => {
            const isPending = item.status === "PENDING";
            const isBusy = processingId === item.id;
            const createdLabel = new Intl.DateTimeFormat("ko-KR", {
              month: "short",
              day: "numeric",
              hour: "2-digit",
              minute: "2-digit",
              hour12: false,
              timeZone: "Asia/Seoul",
            }).format(new Date(item.createdAt));

            return (
              <article
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-xs"
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-bold ring-1 ${getStatusBadgeClass(
                          item.status
                        )}`}
                      >
                        {MATCH_REQUEST_STATUS_LABELS[item.status]}
                      </span>
                      {item.compatibilityScore !== null && (
                        <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                          적합도 {item.compatibilityScore.toFixed(1)}%
                        </span>
                      )}
                      <span className="text-xs text-slate-400">
                        {createdLabel}
                      </span>
                    </div>

                    <div>
                      <h3 className="text-base font-bold text-slate-900">
                        {item.counterpart.name}
                        <span className="ml-2 text-xs font-medium text-slate-500">
                          {[
                            item.counterpart.department,
                            item.counterpart.studentYear,
                            item.counterpart.gender
                              ? GENDER_LABELS[item.counterpart.gender]
                              : null,
                            item.counterpart.isSmoker ? "흡연" : "비흡연",
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </span>
                      </h3>
                    </div>

                    {item.message && (
                      <p className="rounded-xl bg-slate-50 px-3.5 py-2.5 text-sm text-slate-700">
                        “{item.message}”
                      </p>
                    )}
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <Link
                      href={`/compare/${item.counterpart.id}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-slate-50"
                    >
                      <Radar className="h-3.5 w-3.5 text-rose-600" />
                      성향 비교
                    </Link>

                    {activeTab === "RECEIVED" && isPending && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            handleAction(
                              item.id,
                              "REJECT",
                              item.counterpart.name
                            )
                          }
                          disabled={isBusy}
                          className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 transition hover:bg-rose-50 hover:text-rose-700 disabled:opacity-50"
                        >
                          <X className="h-3.5 w-3.5" />
                          거절
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            handleAction(
                              item.id,
                              "ACCEPT",
                              item.counterpart.name
                            )
                          }
                          disabled={isBusy || status === "MATCHED"}
                          className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                          {isBusy ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Check className="h-3.5 w-3.5" />
                          )}
                          수락 (매칭 확정)
                        </button>
                      </>
                    )}

                    {activeTab === "SENT" && isPending && (
                      <button
                        type="button"
                        onClick={() =>
                          handleAction(
                            item.id,
                            "CANCEL",
                            item.counterpart.name
                          )
                        }
                        disabled={isBusy}
                        className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50"
                      >
                        {isBusy ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <X className="h-3.5 w-3.5" />
                        )}
                        신청 취소
                      </button>
                    )}
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
