"use client";

import { useState, type FormEvent } from "react";
import {
  AlertCircle,
  Bug,
  CheckCircle2,
  Clock,
  Loader2,
  MessageSquareText,
  Send,
} from "lucide-react";
import {
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_STATUS_LABELS,
} from "@/lib/constants/domain";
import type { UserFeedbackRow } from "@/types/database";
import type { FeedbackCategory, FeedbackStatus } from "@/types/domain";

const CATEGORIES: FeedbackCategory[] = ["BUG", "MATCHING", "UX", "OTHER"];

function getStatusBadgeClass(status: FeedbackStatus) {
  switch (status) {
    case "OPEN":
      return "bg-amber-50 text-amber-800 ring-amber-200";
    case "IN_PROGRESS":
      return "bg-sky-50 text-sky-700 ring-sky-200";
    case "RESOLVED":
      return "bg-emerald-50 text-emerald-700 ring-emerald-200";
  }
}

interface FeedbackClientProps {
  initialItems: UserFeedbackRow[];
}

export function FeedbackClient({ initialItems }: FeedbackClientProps) {
  const [items, setItems] = useState<UserFeedbackRow[]>(initialItems);
  const [category, setCategory] = useState<FeedbackCategory>("BUG");
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFeedback(null);

    if (title.trim().length < 2) {
      setFeedback({ type: "error", text: "제목은 2자 이상 입력해 주세요." });
      return;
    }

    if (content.trim().length < 10) {
      setFeedback({
        type: "error",
        text: "상세 내용은 10자 이상 입력해 주세요.",
      });
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/feedbacks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          category,
          title: title.trim(),
          content: content.trim(),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.message ?? "제보 접수 중 오류가 발생했습니다.",
        });
        return;
      }

      if (data.item) {
        setItems((prev) => [data.item as UserFeedbackRow, ...prev]);
      }
      setTitle("");
      setContent("");
      setFeedback({
        type: "success",
        text: data.message ?? "제보가 접수되었습니다.",
      });
    } catch {
      setFeedback({
        type: "error",
        text: "네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <p className="text-xs font-semibold text-rose-600">
          동서대학교 기숙사 매칭 서비스 고객 지원
        </p>
        <h1 className="mt-1 text-2xl font-bold text-slate-900">
          오류 제보 및 개선 건의
        </h1>
        <p className="mt-1.5 text-sm text-slate-600">
          서비스 이용 중 발생한 버그, 매칭 점수 문의, UI/UX 개선 의견을 보내
          주시면 기숙사 행정실 관리자가 확인 후 처리 상태를 안내해 드립니다.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* 좌측: 제보 작성 폼 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-5">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Bug className="h-4 w-4 text-rose-600" />
            새 제보 작성
          </h2>

          <form onSubmit={handleSubmit} className="mt-4 space-y-4" noValidate>
            {feedback && (
              <div
                role="alert"
                className={`flex items-start gap-2 rounded-xl border p-3.5 text-xs ${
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

            <div className="space-y-2">
              <span className="block text-xs font-semibold text-slate-700">
                카테고리 선택 <span className="text-rose-600">*</span>
              </span>
              <div className="grid grid-cols-2 gap-2">
                {CATEGORIES.map((cat) => {
                  const meta = FEEDBACK_CATEGORY_LABELS[cat];
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={`rounded-xl border p-3 text-left transition ${
                        active
                          ? "border-rose-600 bg-rose-50 text-rose-900 ring-2 ring-rose-600/20"
                          : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      <p className="text-xs font-bold">{meta.label}</p>
                      <p className="mt-0.5 line-clamp-2 text-[11px] text-slate-500">
                        {meta.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="feedback-title"
                  className="text-xs font-semibold text-slate-700"
                >
                  제목 <span className="text-rose-600">*</span>
                </label>
                <span className="text-[11px] text-slate-400">
                  {title.length} / 100자
                </span>
              </div>
              <input
                id="feedback-title"
                type="text"
                maxLength={100}
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="예: 가중치 저장 시 버튼 반응이 느립니다"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/20"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="feedback-content"
                  className="text-xs font-semibold text-slate-700"
                >
                  상세 내용 <span className="text-rose-600">*</span>
                </label>
                <span className="text-[11px] text-slate-400">
                  {content.length} / 2,000자
                </span>
              </div>
              <textarea
                id="feedback-content"
                rows={5}
                maxLength={2000}
                required
                value={content}
                onChange={(e) => setContent(e.target.value)}
                placeholder="발생한 화면, 상황, 기대 동작 등을 구체적으로 적어 주시면 빠른 확인에 도움이 됩니다. (최소 10자)"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/20"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Send className="h-4 w-4" />
              )}
              {submitting ? "제보 접수 중..." : "오류·건의 제보 제출"}
            </button>
          </form>
        </section>

        {/* 우측: 내가 접수한 제보 처리 현황 */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs lg:col-span-7">
          <div className="flex items-center justify-between border-b border-slate-100 pb-4">
            <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
              <MessageSquareText className="h-4 w-4 text-slate-600" />
              내가 접수한 제보 내역
            </h2>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-bold text-slate-700">
              총 {items.length}건
            </span>
          </div>

          {items.length === 0 ? (
            <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 p-10 text-center">
              <Clock className="mx-auto h-7 w-7 text-slate-300" />
              <p className="mt-2.5 text-sm font-semibold text-slate-700">
                접수한 제보 내역이 없습니다
              </p>
              <p className="mt-1 text-xs text-slate-500">
                왼쪽 폼에서 오류나 건의사항을 접수하면 실시간 처리 상태와 관리자
                답변을 여기서 확인할 수 있습니다.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {items.map((item) => {
                const createdLabel = new Intl.DateTimeFormat("ko-KR", {
                  year: "numeric",
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: false,
                  timeZone: "Asia/Seoul",
                }).format(new Date(item.created_at));

                return (
                  <article
                    key={item.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${getStatusBadgeClass(
                            item.status
                          )}`}
                        >
                          {FEEDBACK_STATUS_LABELS[item.status]}
                        </span>
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 ring-1 ring-slate-200">
                          {FEEDBACK_CATEGORY_LABELS[item.category].label}
                        </span>
                      </div>
                      <span className="text-[11px] text-slate-400">
                        {createdLabel}
                      </span>
                    </div>

                    <h3 className="mt-2.5 text-sm font-bold text-slate-900">
                      {item.title}
                    </h3>
                    <p className="mt-1.5 whitespace-pre-wrap text-xs leading-relaxed text-slate-700">
                      {item.content}
                    </p>

                    {item.admin_reply && (
                      <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5">
                        <p className="text-[11px] font-bold text-emerald-800">
                          기숙사 관리자 답변
                        </p>
                        <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-emerald-950">
                          {item.admin_reply}
                        </p>
                      </div>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
