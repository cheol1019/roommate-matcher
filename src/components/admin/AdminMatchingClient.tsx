"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  Search,
  Sparkles,
  UsersRound,
} from "lucide-react";
import {
  GENDER_LABELS,
  MATCHING_STATUS_LABELS,
} from "@/lib/constants/domain";
import { AdminResetControls } from "@/components/admin/AdminResetControls";
import type { GenderType, MatchingStatus, MatchType } from "@/types/domain";

export interface UnmatchedStudentView {
  id: string;
  name: string;
  studentId: string | null;
  department: string | null;
  gender: GenderType | null;
  isSmoker: boolean;
  matchingStatus: MatchingStatus;
  emailVerified: boolean;
  hasProfile: boolean;
}

export interface ConfirmedPairView {
  id: string;
  userAName: string;
  userBName: string;
  gender: GenderType | null;
  isSmoker: boolean;
  matchType: MatchType;
  compatibilityScore: number | null;
  matchedAt: string;
}

interface AdminMatchingClientProps {
  semester: string;
  unmatchedEligible: UnmatchedStudentView[];
  surveyPendingCount: number;
  recentMatches: ConfirmedPairView[];
}

export function AdminMatchingClient({
  semester,
  unmatchedEligible,
  surveyPendingCount,
  recentMatches,
}: AdminMatchingClientProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [groupFilter, setGroupFilter] = useState<string>("ALL");
  const [running, setRunning] = useState(false);
  const [resultBanner, setResultBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const hardFilterGroups = useMemo(() => {
    const defs = [
      {
        key: "MALE_false",
        label: "남성 · 비흡연",
        gender: "MALE" as const,
        isSmoker: false,
      },
      {
        key: "MALE_true",
        label: "남성 · 흡연",
        gender: "MALE" as const,
        isSmoker: true,
      },
      {
        key: "FEMALE_false",
        label: "여성 · 비흡연",
        gender: "FEMALE" as const,
        isSmoker: false,
      },
      {
        key: "FEMALE_true",
        label: "여성 · 흡연",
        gender: "FEMALE" as const,
        isSmoker: true,
      },
    ];

    return defs.map((def) => {
      const count = unmatchedEligible.filter(
        (u) => u.gender === def.gender && u.isSmoker === def.isSmoker
      ).length;
      return {
        ...def,
        count,
        expectedPairs: Math.floor(count / 2),
        remainder: count % 2,
      };
    });
  }, [unmatchedEligible]);

  const totalExpectedPairs = hardFilterGroups.reduce(
    (sum, g) => sum + g.expectedPairs,
    0
  );

  const filteredStudents = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return unmatchedEligible.filter((student) => {
      const groupKey = `${student.gender}_${student.isSmoker}`;
      if (groupFilter !== "ALL" && groupKey !== groupFilter) {
        return false;
      }
      if (!keyword) return true;
      return (
        student.name.toLowerCase().includes(keyword) ||
        (student.studentId ?? "").toLowerCase().includes(keyword) ||
        (student.department ?? "").toLowerCase().includes(keyword)
      );
    });
  }, [unmatchedEligible, search, groupFilter]);

  const handleRunBatch = async () => {
    if (totalExpectedPairs === 0) return;

    const confirmed = window.confirm(
      `${semester}학기 미매칭 대상자 중 하드 필터 기준 최대 ${totalExpectedPairs}쌍(${totalExpectedPairs * 2}명)을 1:1 자동 일괄 배정(ADMIN_BATCH)하시겠습니까?\n배정된 학생들의 기존 대기 신청은 모두 자동 취소됩니다.`
    );
    if (!confirmed) return;

    setRunning(true);
    setResultBanner(null);

    try {
      const res = await fetch("/api/admin/matching/batch", {
        method: "POST",
      });
      const data = await res.json();

      if (!res.ok) {
        setResultBanner({
          type: "error",
          text: data.message ?? "일괄 배정 실행 중 오류가 발생했습니다.",
        });
        return;
      }

      setResultBanner({
        type: "success",
        text: data.message ?? "일괄 배정이 완료되었습니다.",
      });
      router.refresh();
    } catch {
      setResultBanner({
        type: "error",
        text: "네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
      });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* 상단 액션 헤더 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-xs font-semibold text-rose-600">
              {semester}학기 관리자 일괄 배정 (ADMIN_BATCH)
            </p>
            <h1 className="mt-0.5 text-2xl font-bold text-slate-900">
              미매칭자 일괄 배정
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              설문을 완료한 미매칭 인원(<code>MATCHING_READY</code>,{" "}
              <code>REQUEST_PENDING</code>)을 성별·흡연 여부 하드 필터 그룹
              내에서 상호 적합도 순으로 1:1 자동 배정합니다.
              {surveyPendingCount > 0 && (
                <span className="ml-1 text-xs font-medium text-slate-500">
                  (설문 미완료 {surveyPendingCount}명 제외)
                </span>
              )}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <AdminResetControls semester={semester} />
            <button
              type="button"
              onClick={handleRunBatch}
              disabled={running || totalExpectedPairs === 0}
              className="inline-flex shrink-0 items-center justify-center gap-2 rounded-xl bg-rose-600 px-5 py-3 text-sm font-semibold text-white shadow-xs transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              {running ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Sparkles className="h-4 w-4" />
              )}
              {running
                ? "일괄 배정 실행 중..."
                : `1:1 자동 일괄 배정 실행 (예상 ${totalExpectedPairs}쌍)`}
            </button>
          </div>
        </div>

        {/* 4개 하드 필터 그룹 카드 */}
        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {hardFilterGroups.map((group) => (
            <button
              key={group.key}
              type="button"
              onClick={() =>
                setGroupFilter((prev) =>
                  prev === group.key ? "ALL" : group.key
                )
              }
              className={`rounded-xl border p-4 text-left transition ${
                groupFilter === group.key
                  ? "border-rose-600 bg-rose-50/70 ring-2 ring-rose-600/20"
                  : "border-slate-200 bg-slate-50/60 hover:bg-slate-100/70"
              }`}
            >
              <p className="text-xs font-bold text-slate-900">{group.label}</p>
              <p className="mt-1.5 text-2xl font-extrabold text-slate-900">
                {group.count}
                <span className="ml-0.5 text-xs font-medium text-slate-500">
                  명 대기
                </span>
              </p>
              <p className="mt-1 text-xs text-slate-600">
                배정 가능{" "}
                <strong className="text-emerald-700">
                  {group.expectedPairs}쌍
                </strong>{" "}
                · 잔여 {group.remainder}명
              </p>
            </button>
          ))}
        </div>
      </section>

      {resultBanner && (
        <div
          role="alert"
          className={`flex items-start gap-2.5 rounded-xl border p-4 text-sm ${
            resultBanner.type === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
        >
          {resultBanner.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          )}
          <span>{resultBanner.text}</span>
        </div>
      )}

      {/* 미매칭 대상자 테이블 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <UsersRound className="h-4 w-4 text-rose-600" />
            일괄 배정 대상 미매칭 인원 ({filteredStudents.length}명)
          </h2>

          <div className="flex flex-wrap items-center gap-2">
            {groupFilter !== "ALL" && (
              <button
                type="button"
                onClick={() => setGroupFilter("ALL")}
                className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                필터 초기화
              </button>
            )}
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="이름·학번·학과 검색"
                className="rounded-xl border border-slate-300 bg-white py-1.5 pr-3 pl-9 text-xs text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {filteredStudents.length === 0 ? (
          <div className="mt-5 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-8 text-center text-sm text-slate-500">
            현재 조건에 해당하는 미매칭 배정 대상자가 없습니다.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">이름</th>
                  <th className="py-2.5 pr-4">학번</th>
                  <th className="py-2.5 pr-4">학과</th>
                  <th className="py-2.5 pr-4">하드 필터</th>
                  <th className="py-2.5 pr-4">현재 상태</th>
                  <th className="py-2.5">프로필 점수</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredStudents.map((student) => (
                  <tr key={student.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-bold text-slate-900">
                      {student.name}
                    </td>
                    <td className="py-3 pr-4 font-mono text-xs text-slate-600">
                      {student.studentId ?? "-"}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600">
                      {student.department ?? "-"}
                    </td>
                    <td className="py-3 pr-4 text-xs">
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
                        {student.gender ? GENDER_LABELS[student.gender] : "-"}{" "}
                        · {student.isSmoker ? "흡연" : "비흡연"}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-xs">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${
                          student.matchingStatus === "REQUEST_PENDING"
                            ? "bg-amber-50 text-amber-800"
                            : "bg-sky-50 text-sky-700"
                        }`}
                      >
                        {MATCHING_STATUS_LABELS[student.matchingStatus]}
                      </span>
                    </td>
                    <td className="py-3 text-xs">
                      {student.hasProfile ? (
                        <span className="font-semibold text-emerald-700">
                          설문 완료
                        </span>
                      ) : (
                        <span className="text-slate-400">기본값 사용</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* 최근 확정 매칭 내역 */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <h2 className="text-base font-bold text-slate-900">
          {semester}학기 확정 매칭 내역 ({recentMatches.length}쌍)
        </h2>
        {recentMatches.length === 0 ? (
          <p className="mt-3 text-sm text-slate-500">
            아직 확정된 매칭 내역이 없습니다.
          </p>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[600px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">매칭 쌍</th>
                  <th className="py-2.5 pr-4">하드 필터</th>
                  <th className="py-2.5 pr-4">배정 유형</th>
                  <th className="py-2.5 pr-4">적합도</th>
                  <th className="py-2.5">확정 일시</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {recentMatches.map((pair) => (
                  <tr key={pair.id} className="hover:bg-slate-50/70">
                    <td className="py-3 pr-4 font-bold text-slate-900">
                      {pair.userAName} ↔ {pair.userBName}
                    </td>
                    <td className="py-3 pr-4 text-xs text-slate-600">
                      {pair.gender ? GENDER_LABELS[pair.gender] : "-"} ·{" "}
                      {pair.isSmoker ? "흡연" : "비흡연"}
                    </td>
                    <td className="py-3 pr-4 text-xs">
                      <span
                        className={`rounded-full px-2.5 py-0.5 font-semibold ${
                          pair.matchType === "ADMIN_BATCH"
                            ? "bg-indigo-50 text-indigo-700"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {pair.matchType === "ADMIN_BATCH"
                          ? "관리자 일괄배정"
                          : "학생 상호수락"}
                      </span>
                    </td>
                    <td className="py-3 pr-4 text-xs font-bold text-rose-600">
                      {pair.compatibilityScore !== null
                        ? `${pair.compatibilityScore.toFixed(1)}%`
                        : "-"}
                    </td>
                    <td className="py-3 text-xs text-slate-500">
                      {new Intl.DateTimeFormat("ko-KR", {
                        month: "short",
                        day: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                        hour12: false,
                        timeZone: "Asia/Seoul",
                      }).format(new Date(pair.matchedAt))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
