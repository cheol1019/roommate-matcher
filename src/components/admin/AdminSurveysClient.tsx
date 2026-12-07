"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Save,
  Trash2,
  X,
} from "lucide-react";
import { TRAIT_METADATA, TRAIT_ORDER } from "@/lib/constants/domain";
import type { SurveyQuestionRow } from "@/types/database";
import type { SurveyQuestionOption, TraitCategory } from "@/types/domain";

const DEFAULT_OPTIONS: SurveyQuestionOption[] = [
  { value: 1, label: "매우 낮음", score: 0 },
  { value: 2, label: "낮은 편", score: 25 },
  { value: 3, label: "보통", score: 50 },
  { value: 4, label: "높은 편", score: 75 },
  { value: 5, label: "매우 높음", score: 100 },
];

interface EditorState {
  mode: "CREATE" | "EDIT";
  id?: string;
  code: string;
  category: TraitCategory;
  sub_metric: string;
  question_text: string;
  description: string;
  display_order: number;
  is_active: boolean;
  options: SurveyQuestionOption[];
}

interface AdminSurveysClientProps {
  initialQuestions: SurveyQuestionRow[];
}

export function AdminSurveysClient({
  initialQuestions,
}: AdminSurveysClientProps) {
  const router = useRouter();
  const [questions, setQuestions] =
    useState<SurveyQuestionRow[]>(initialQuestions);
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [saving, setSaving] = useState(false);
  const [togglingId, setTogglingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const openCreateModal = () => {
    setFeedback(null);
    setEditor({
      mode: "CREATE",
      code: "",
      category: "sleep",
      sub_metric: "",
      question_text: "",
      description: "",
      display_order: questions.length + 1,
      is_active: true,
      options: DEFAULT_OPTIONS.map((o) => ({ ...o })),
    });
  };

  const openEditModal = (q: SurveyQuestionRow) => {
    setFeedback(null);
    setEditor({
      mode: "EDIT",
      id: q.id,
      code: q.code,
      category: q.category,
      sub_metric: q.sub_metric,
      question_text: q.question_text,
      description: q.description ?? "",
      display_order: q.display_order,
      is_active: q.is_active,
      options: q.options.map((o) => ({ ...o })),
    });
  };

  const handleToggleActive = async (q: SurveyQuestionRow) => {
    setTogglingId(q.id);
    setFeedback(null);
    try {
      const res = await fetch(`/api/admin/surveys/${q.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ is_active: !q.is_active }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.message ?? "사용 여부 변경에 실패했습니다.",
        });
        return;
      }

      setQuestions((prev) =>
        prev.map((item) =>
          item.id === q.id ? (data.item as SurveyQuestionRow) : item
        )
      );
      setFeedback({
        type: "success",
        text: `"${q.question_text}" 문항이 ${!q.is_active ? "활성화" : "비활성화"}되었습니다.`,
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "네트워크 오류가 발생했습니다.",
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleSaveEditor = async () => {
    if (!editor) return;
    setSaving(true);
    setFeedback(null);

    try {
      const url =
        editor.mode === "CREATE"
          ? "/api/admin/surveys"
          : `/api/admin/surveys/${editor.id}`;
      const method = editor.mode === "CREATE" ? "POST" : "PATCH";

      const payload =
        editor.mode === "CREATE"
          ? {
              code: editor.code.trim().toUpperCase(),
              category: editor.category,
              sub_metric: editor.sub_metric.trim(),
              question_text: editor.question_text.trim(),
              description: editor.description.trim(),
              display_order: Number(editor.display_order),
              is_active: editor.is_active,
              options: editor.options.map((opt, idx) => ({
                value: idx + 1,
                label: opt.label.trim(),
                score: Number(opt.score),
              })),
            }
          : {
              category: editor.category,
              sub_metric: editor.sub_metric.trim(),
              question_text: editor.question_text.trim(),
              description: editor.description.trim(),
              display_order: Number(editor.display_order),
              is_active: editor.is_active,
              options: editor.options.map((opt, idx) => ({
                value: idx + 1,
                label: opt.label.trim(),
                score: Number(opt.score),
              })),
            };

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();

      if (!res.ok) {
        setFeedback({
          type: "error",
          text: data.message ?? "문항 저장 중 오류가 발생했습니다.",
        });
        return;
      }

      const saved = data.item as SurveyQuestionRow;
      setQuestions((prev) => {
        const next =
          editor.mode === "CREATE"
            ? [...prev, saved]
            : prev.map((item) => (item.id === saved.id ? saved : item));
        return next.sort((a, b) => a.display_order - b.display_order);
      });
      setEditor(null);
      setFeedback({
        type: "success",
        text: data.message ?? "설문 문항이 저장되었습니다.",
      });
      router.refresh();
    } catch {
      setFeedback({
        type: "error",
        text: "네트워크 오류가 발생했습니다.",
      });
    } finally {
      setSaving(false);
    }
  };

  const updateOption = (
    idx: number,
    field: "label" | "score",
    value: string | number
  ) => {
    if (!editor) return;
    setEditor({
      ...editor,
      options: editor.options.map((opt, i) =>
        i === idx ? { ...opt, [field]: value } : opt
      ),
    });
  };

  const addOptionRow = () => {
    if (!editor || editor.options.length >= 10) return;
    setEditor({
      ...editor,
      options: [
        ...editor.options,
        { value: editor.options.length + 1, label: "", score: 50 },
      ],
    });
  };

  const removeOptionRow = (idx: number) => {
    if (!editor || editor.options.length <= 2) return;
    setEditor({
      ...editor,
      options: editor.options
        .filter((_, i) => i !== idx)
        .map((opt, i) => ({ ...opt, value: i + 1 })),
    });
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <p className="text-xs font-semibold text-rose-600">
              5대 성향 영역 설문 구성
            </p>
            <h1 className="mt-0.5 text-2xl font-bold text-slate-900">
              설문 문항 관리
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              <code>survey_questions</code> 테이블의 문항 추가, 5대 영역·세부
              지표·선택지 배점 수정 및 사용 여부(<code>is_active</code>)를
              관리합니다. 동일 영역의 복수 활성 문항은 평균으로 계산됩니다.
            </p>
          </div>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-rose-700"
          >
            <Plus className="h-4 w-4" />새 문항 추가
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

      {/* 문항 목록 */}
      <div className="space-y-4">
        {questions.map((q) => {
          const meta = TRAIT_METADATA[q.category];
          const isToggling = togglingId === q.id;
          return (
            <article
              key={q.id}
              className={`rounded-2xl border bg-white p-5 shadow-xs transition ${
                q.is_active ? "border-slate-200" : "border-slate-200 opacity-65"
              }`}
            >
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-md bg-rose-50 px-2 py-0.5 text-xs font-bold text-rose-700 ring-1 ring-rose-200/70">
                      {meta.label} ({q.category})
                    </span>
                    <span className="rounded-md bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                      {q.code}
                    </span>
                    <span className="text-xs text-slate-500">
                      지표: {q.sub_metric} · 순서 #{q.display_order}
                    </span>
                  </div>
                  <h2 className="text-base font-bold text-slate-900">
                    {q.question_text}
                  </h2>
                  {q.description && (
                    <p className="text-xs text-slate-500">{q.description}</p>
                  )}
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleToggleActive(q)}
                    disabled={isToggling}
                    className={`rounded-xl border px-3 py-1.5 text-xs font-semibold transition ${
                      q.is_active
                        ? "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                        : "border-slate-300 bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {isToggling
                      ? "변경 중..."
                      : q.is_active
                        ? "사용 중 (ON)"
                        : "미사용 (OFF)"}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(q)}
                    className="inline-flex items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <Edit3 className="h-3.5 w-3.5" />
                    수정
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-5">
                {q.options.map((opt) => (
                  <div
                    key={opt.value}
                    className="rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
                  >
                    <p className="font-semibold text-slate-800">{opt.label}</p>
                    <p className="mt-0.5 text-[11px] font-medium text-rose-600">
                      선택 {opt.value} · {opt.score}점
                    </p>
                  </div>
                ))}
              </div>
            </article>
          );
        })}
      </div>

      {/* 추가 / 수정 모달 */}
      {editor && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
        >
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between border-b border-slate-100 pb-4">
              <h2 className="text-lg font-bold text-slate-900">
                {editor.mode === "CREATE"
                  ? "새 설문 문항 추가"
                  : `설문 문항 수정 (${editor.code})`}
              </h2>
              <button
                type="button"
                onClick={() => setEditor(null)}
                aria-label="닫기"
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    문항 코드 *
                  </label>
                  <input
                    type="text"
                    disabled={editor.mode === "EDIT"}
                    value={editor.code}
                    onChange={(e) =>
                      setEditor({
                        ...editor,
                        code: e.target.value.toUpperCase(),
                      })
                    }
                    placeholder="예: CLEAN_DESK"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-mono text-xs text-slate-900 disabled:bg-slate-100"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    5대 영역 *
                  </label>
                  <select
                    value={editor.category}
                    onChange={(e) =>
                      setEditor({
                        ...editor,
                        category: e.target.value as TraitCategory,
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  >
                    {TRAIT_ORDER.map((cat) => (
                      <option key={cat} value={cat}>
                        {TRAIT_METADATA[cat].label} ({cat})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    세부 지표 *
                  </label>
                  <input
                    type="text"
                    value={editor.sub_metric}
                    onChange={(e) =>
                      setEditor({ ...editor, sub_metric: e.target.value })
                    }
                    placeholder="예: bedtime"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                <div className="space-y-1 sm:col-span-3">
                  <label className="text-xs font-semibold text-slate-700">
                    설문 문항 내용 *
                  </label>
                  <input
                    type="text"
                    value={editor.question_text}
                    onChange={(e) =>
                      setEditor({ ...editor, question_text: e.target.value })
                    }
                    placeholder="학생에게 보여질 질문을 입력하세요"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-xs font-semibold text-slate-700">
                    표시 순서
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={999}
                    value={editor.display_order}
                    onChange={(e) =>
                      setEditor({
                        ...editor,
                        display_order: Number(e.target.value || 0),
                      })
                    }
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-semibold text-slate-700">
                  부가 설명 (선택)
                </label>
                <input
                  type="text"
                  value={editor.description}
                  onChange={(e) =>
                    setEditor({ ...editor, description: e.target.value })
                  }
                  placeholder="문항 하단에 표시될 안내 문구"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                />
              </div>

              {/* 선택지 목록 편집 */}
              <div className="space-y-2 rounded-xl border border-slate-200 bg-slate-50 p-4">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-800">
                    선택지 및 환산 점수 (0~100점)
                  </span>
                  <button
                    type="button"
                    onClick={addOptionRow}
                    disabled={editor.options.length >= 10}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-40"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    선택지 추가
                  </button>
                </div>

                <div className="space-y-2">
                  {editor.options.map((opt, idx) => (
                    <div key={idx} className="flex items-center gap-2">
                      <span className="w-6 shrink-0 text-center text-xs font-bold text-slate-500">
                        {idx + 1}
                      </span>
                      <input
                        type="text"
                        value={opt.label}
                        onChange={(e) =>
                          updateOption(idx, "label", e.target.value)
                        }
                        placeholder="선택지 문구"
                        className="flex-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-slate-900"
                      />
                      <div className="flex items-center gap-1">
                        <input
                          type="number"
                          min={0}
                          max={100}
                          value={opt.score}
                          onChange={(e) =>
                            updateOption(
                              idx,
                              "score",
                              Number(e.target.value || 0)
                            )
                          }
                          className="w-16 rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-right text-xs font-bold text-slate-900"
                        />
                        <span className="text-xs text-slate-500">점</span>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeOptionRow(idx)}
                        disabled={editor.options.length <= 2}
                        aria-label="선택지 삭제"
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="mt-6 flex items-center justify-end gap-2 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setEditor(null)}
                disabled={saving}
                className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleSaveEditor}
                disabled={saving}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-5 py-2 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Save className="h-4 w-4" />
                )}
                {saving ? "저장 중..." : "문항 저장"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
