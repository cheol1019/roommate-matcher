"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  Loader2,
  Save,
  X,
} from "lucide-react";
import {
  FEEDBACK_CATEGORY_LABELS,
  FEEDBACK_STATUS_LABELS,
} from "@/lib/constants/domain";
import type { FeedbackCategory, FeedbackStatus } from "@/types/domain";

export interface AdminFeedbackItemView {
  id: string;
  category: FeedbackCategory;
  title: string;
  content: string;
  status: FeedbackStatus;
  admin_reply: string | null;
  created_at: string;
  resolved_at: string | null;
  submitter: {
    name: string;
    email: string;
    studentId: string | null;
    department: string | null;
  } | null;
}

interface AdminFeedbacksClientProps {
  initialItems: AdminFeedbackItemView[];
}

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

export function AdminFeedbacksClient({
  initialItems,
}: AdminFeedbacksClientProps) {
  const router = useRouter();
  const [items, setItems] = useState<AdminFeedbackItemView[]>(initialItems);
  const [statusFilter, setStatusFilter] = useState<"ALL" | FeedbackStatus>(
    "ALL"
  );
  const [categoryFilter, setCategoryFilter] = useState<
    "ALL" | FeedbackCategory
  >("ALL");

  const [selected, setSelected] = useState<AdminFeedbackItemView | null>(null);
  const [editStatus, setEditStatus] = useState<FeedbackStatus>("OPEN");
  const [editReply, setEditReply] = useState("");
  const [saving, setSaving] = useState(false);
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const openDetail = (item: AdminFeedbackItemView) => {
    setSelected(item);
    setEditStatus(item.status);
    setEditReply(item.admin_reply ?? "");
    setBanner(null);
  };

  const filtered = useMemo(() => {
    return items.filter((item) => {
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      if (categoryFilter !== "ALL" && item.category !== categoryFilter)
        return false;
      return true;
    });
  }, [items, statusFilter, categoryFilter]);

  const handleSave = async () => {
    if (!selected) return;
    setSaving(true);
    setBanner(null);

    try {
      const res = await fetch(`/api/admin/feedbacks/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          status: editStatus,
          admin_reply: editReply.trim(),
        }),
      });
      const data = await res.json();

      if (!res.ok) {
        setBanner({
          type: "error",
          text: data.message ?? "피드백 저장 중 오류가 발생했습니다.",
        });
        return;
      }

      const updatedRow = data.item as {
        status: FeedbackStatus;
        admin_reply: string | null;
        resolved_at: string | null;
      };

      setItems((prev) =>
        prev.map((item) =>
          item.id === selected.id
            ? {
                ...item,
                status: updatedRow.status,
                admin_reply: updatedRow.admin_reply,
                resolved_at: updatedRow.resolved_at,
              }
            : item
        )
      );
      setSelected(null);
      setBanner({
        type: "success",
        text: data.message ?? "피드백 처리 상태와 답변이 저장되었습니다.",
      });
      router.refresh();
    } catch {
      setBanner({
        type: "error",
        text: "네트워크 오류가 발생했습니다.",
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <p className="text-xs font-semibold text-rose-600">
          재학생 오류·건의 제보 처리
        </p>
        <h1 className="mt-0.5 text-2xl font-bold text-slate-900">
          피드백 상세 관리
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          접수된 학생 제보의 상세 내용을 확인하고 처리 상태(접수 대기 / 처리 중
          / 처리 완료) 변경 및 관리자 답변을 등록할 수 있습니다.
        </p>

        {/* 필터 바 */}
        <div className="mt-5 flex flex-wrap items-center gap-2">
          {(["ALL", "OPEN", "IN_PROGRESS", "RESOLVED"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-xl px-3 py-1.5 text-xs font-semibold transition ${
                statusFilter === st
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200"
              }`}
            >
              {st === "ALL" ? "전체 상태" : FEEDBACK_STATUS_LABELS[st]}
            </button>
          ))}

          <select
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as "ALL" | FeedbackCategory)
            }
            className="ml-auto rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">전체 카테고리</option>
            <option value="BUG">{FEEDBACK_CATEGORY_LABELS.BUG.label}</option>
            <option value="MATCHING">
              {FEEDBACK_CATEGORY_LABELS.MATCHING.label}
            </option>
            <option value="UX">{FEEDBACK_CATEGORY_LABELS.UX.label}</option>
            <option value="OTHER">{FEEDBACK_CATEGORY_LABELS.OTHER.label}</option>
          </select>
        </div>
      </section>

      {banner && (
        <div
          role="alert"
          className={`flex items-start gap-2.5 rounded-xl border p-4 text-sm ${
            banner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {banner.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          )}
          <span>{banner.text}</span>
        </div>
      )}

      {/* 제보 목록 테이블 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-sm text-slate-500">
            조건에 해당하는 피드백 제보가 없습니다.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">상태</th>
                  <th className="py-2.5 pr-4">카테고리</th>
                  <th className="py-2.5 pr-4">제목</th>
                  <th className="py-2.5 pr-4">제보자</th>
                  <th className="py-2.5 pr-4">접수 일시</th>
                  <th className="py-2.5 text-right">관리</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((item) => (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${getStatusBadgeClass(
                          item.status
                        )}`}
                      >
                        {FEEDBACK_STATUS_LABELS[item.status]}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-xs font-medium text-slate-600">
                      {FEEDBACK_CATEGORY_LABELS[item.category].label}
                    </td>
                    <td className="py-3 pr-4">
                      <p className="max-w-xs truncate font-bold text-slate-900">
                        {item.title}
                      </p>
                      {item.admin_reply && (
                        <p className="mt-0.5 text-[11px] font-medium text-emerald-600">
                          답변 등록됨
                        </p>
                      )}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600">
                      {item.submitter ? (
                        <div>
                          <p className="font-semibold text-slate-800">
                            {item.submitter.name}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {item.submitter.studentId ?? item.submitter.email}
                          </p>
                        </div>
                      ) : (
                        "탈퇴/알 수 없음"
                      )}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-500">
                      {new Intl.DateTimeFormat("ko-KR", {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: false,
                        timeZone: "Asia/Seoul",
                      }).format(new Date(item.created_at))}
                    </td>
                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => openDetail(item)}
                        className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 transition hover:bg-slate-100"
                      >
                        <Eye className="h-3.5 w-3.5 text-rose-600" />
                        자세히 보기
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 자세히 보기 상세 모달 */}
      {selected && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ${getStatusBadgeClass(
                      selected.status
                    )}`}
                  >
                    {FEEDBACK_STATUS_LABELS[selected.status]}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    {FEEDBACK_CATEGORY_LABELS[selected.category].label}
                  </span>
                </div>
                <h2 className="mt-2 text-lg font-bold text-slate-900">
                  {selected.title}
                </h2>
                {selected.submitter && (
                  <p className="mt-1 text-xs text-slate-500">
                    제보자: {selected.submitter.name} (
                    {selected.submitter.email}
                    {selected.submitter.department
                      ? ` · ${selected.submitter.department}`
                      : ""}
                    )
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                aria-label="닫기"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-5">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-semibold text-slate-500">
                  제보 상세 내용
                </p>
                <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-800">
                  {selected.content}
                </p>
              </div>

              <div className="space-y-2">
                <label className="block text-xs font-bold text-slate-700">
                  처리 상태 변경
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(["OPEN", "IN_PROGRESS", "RESOLVED"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setEditStatus(st)}
                      className={`rounded-xl border px-3 py-2 text-xs font-bold transition ${
                        editStatus === st
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                      }`}
                    >
                      {FEEDBACK_STATUS_LABELS[st]}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="admin-feedback-reply"
                  className="block text-xs font-bold text-slate-700"
                >
                  관리자 답변 (학생 화면에 표시됨)
                </label>
                <textarea
                  id="admin-feedback-reply"
                  rows={4}
                  maxLength={2000}
                  value={editReply}
                  onChange={(e) => setEditReply(e.target.value)}
                  placeholder="학생에게 전달할 확인 결과 및 조치 안내를 입력하세요."
                  className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/20"
                />
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setSelected(null)}
                disabled={saving}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                닫기
              </button>
              <button
                type="button"
                onClick={handleSave}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {saving ? "저장 중..." : "상태 및 답변 저장"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
