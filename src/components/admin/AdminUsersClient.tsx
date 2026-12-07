"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  Link2Off,
  Loader2,
  MailWarning,
  Search,
  UserCheck,
} from "lucide-react";
import {
  GENDER_LABELS,
  MATCHING_STATUS_LABELS,
} from "@/lib/constants/domain";
import type { GenderType, MatchingStatus } from "@/types/domain";

export interface AdminStudentAccountView {
  id: string;
  name: string;
  email: string;
  studentId: string | null;
  department: string | null;
  gender: GenderType | null;
  isSmoker: boolean;
  matchingStatus: MatchingStatus;
  emailVerified: boolean;
  isActive: boolean;
  createdAt: string;
  matchedPartnerName: string | null;
}

interface AdminUsersClientProps {
  semester: string;
  initialUsers: AdminStudentAccountView[];
}

export function AdminUsersClient({
  semester,
  initialUsers,
}: AdminUsersClientProps) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | MatchingStatus>(
    "ALL"
  );
  const [activeFilter, setActiveFilter] = useState<
    "ALL" | "ACTIVE" | "INACTIVE"
  >("ALL");

  const [busyKey, setBusyKey] = useState<string | null>(null);
  const [banner, setBanner] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const filtered = useMemo(() => {
    const keyword = search.trim().toLowerCase();
    return initialUsers.filter((u) => {
      if (statusFilter !== "ALL" && u.matchingStatus !== statusFilter) {
        return false;
      }
      if (activeFilter === "ACTIVE" && !u.isActive) return false;
      if (activeFilter === "INACTIVE" && u.isActive) return false;
      if (!keyword) return true;
      return (
        u.name.toLowerCase().includes(keyword) ||
        u.email.toLowerCase().includes(keyword) ||
        (u.studentId ?? "").toLowerCase().includes(keyword) ||
        (u.department ?? "").toLowerCase().includes(keyword)
      );
    });
  }, [initialUsers, search, statusFilter, activeFilter]);

  const runAction = async (
    user: AdminStudentAccountView,
    action: "RESET_VERIFICATION" | "UNMATCH" | "TOGGLE_ACTIVE"
  ) => {
    const confirmMessages: Record<typeof action, string> = {
      RESET_VERIFICATION: `${user.name}님의 웹메일(@dsu.ac.kr) 인증을 초기화하시겠습니까?\n초기화 후 해당 학생은 이메일 재인증을 완료해야 서비스를 이용할 수 있습니다.`,
      UNMATCH: `${user.name}님${user.matchedPartnerName ? `(룸메이트: ${user.matchedPartnerName}님)` : ""}의 ${semester}학기 확정 매칭을 강제 해제하시겠습니까?\n두 학생의 match_results 기록이 삭제되고 매칭 상태가 복구됩니다.`,
      TOGGLE_ACTIVE: user.isActive
        ? `${user.name}님의 계정을 정지(비활성화)하시겠습니까?`
        : `${user.name}님의 계정을 다시 활성화하시겠습니까?`,
    };

    if (!window.confirm(confirmMessages[action])) {
      return;
    }

    const key = `${user.id}:${action}`;
    setBusyKey(key);
    setBanner(null);

    try {
      const res = await fetch(`/api/admin/users/${user.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      });
      const data = await res.json();

      if (!res.ok) {
        setBanner({
          type: "error",
          text: data.message ?? "계정 관리 작업 처리에 실패했습니다.",
        });
        return;
      }

      setBanner({
        type: "success",
        text: data.message ?? "계정 상태가 변경되었습니다.",
      });
      router.refresh();
    } catch {
      setBanner({
        type: "error",
        text: "네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.",
      });
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <p className="text-xs font-semibold text-rose-600">
          재학생 계정 · 인증 · 매칭 상태 관리
        </p>
        <h1 className="mt-0.5 text-2xl font-bold text-slate-900">계정 관리</h1>
        <p className="mt-1 text-sm text-slate-600">
          재학생 계정을 검색하고 웹메일 인증 초기화, 확정 매칭 강제 해제(
          <code>match_results</code> 삭제 및 상태 복구), 계정 활성화·정지를
          수행할 수 있습니다.
        </p>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[240px] flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="이름, 학번, @dsu.ac.kr 이메일, 학과 검색"
              className="w-full rounded-xl border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none"
            />
          </div>

          <select
            value={statusFilter}
            onChange={(e) =>
              setStatusFilter(e.target.value as "ALL" | MatchingStatus)
            }
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">전체 매칭 상태</option>
            <option value="SURVEY_PENDING">설문 미완료</option>
            <option value="MATCHING_READY">매칭 대기</option>
            <option value="REQUEST_PENDING">신청 진행중</option>
            <option value="MATCHED">매칭 확정</option>
          </select>

          <select
            value={activeFilter}
            onChange={(e) =>
              setActiveFilter(
                e.target.value as "ALL" | "ACTIVE" | "INACTIVE"
              )
            }
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700"
          >
            <option value="ALL">전체 계정 상태</option>
            <option value="ACTIVE">활성 계정</option>
            <option value="INACTIVE">정지 계정</option>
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

      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-sm font-bold text-slate-800">
            재학생 목록 ({filtered.length}명)
          </h2>
        </div>

        {filtered.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-10 text-center text-sm text-slate-500">
            검색 조건에 일치하는 재학생 계정이 없습니다.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px] border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 text-xs font-semibold text-slate-500">
                  <th className="py-2.5 pr-4">학생 정보</th>
                  <th className="py-2.5 pr-4">하드 필터</th>
                  <th className="py-2.5 pr-4">웹메일 인증</th>
                  <th className="py-2.5 pr-4">매칭 상태</th>
                  <th className="py-2.5 pr-4">계정 상태</th>
                  <th className="py-2.5 text-right">관리 작업</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((user) => {
                  const isResetBusy =
                    busyKey === `${user.id}:RESET_VERIFICATION`;
                  const isUnmatchBusy = busyKey === `${user.id}:UNMATCH`;
                  const isToggleBusy = busyKey === `${user.id}:TOGGLE_ACTIVE`;
                  const anyBusy = busyKey !== null;

                  return (
                    <tr key={user.id} className="hover:bg-slate-50/70">
                      <td className="py-3.5 pr-4">
                        <p className="font-bold text-slate-900">
                          {user.name}
                          {user.studentId && (
                            <span className="ml-1.5 font-mono text-xs font-normal text-slate-500">
                              ({user.studentId})
                            </span>
                          )}
                        </p>
                        <p className="text-xs text-slate-500">
                          {user.email}
                          {user.department ? ` · ${user.department}` : ""}
                        </p>
                      </td>
                      <td className="py-3.5 pr-4 text-xs text-slate-600">
                        {user.gender ? GENDER_LABELS[user.gender] : "-"} ·{" "}
                        {user.isSmoker ? "흡연" : "비흡연"}
                      </td>
                      <td className="py-3.5 pr-4 text-xs">
                        {user.emailVerified ? (
                          <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 font-semibold text-emerald-700 ring-1 ring-emerald-200">
                            인증 완료
                          </span>
                        ) : (
                          <span className="rounded-full bg-amber-50 px-2.5 py-0.5 font-semibold text-amber-800 ring-1 ring-amber-200">
                            미인증
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 text-xs">
                        <p className="font-semibold text-slate-800">
                          {MATCHING_STATUS_LABELS[user.matchingStatus]}
                        </p>
                        {user.matchedPartnerName && (
                          <p className="mt-0.5 text-[11px] text-emerald-700">
                            룸메이트: {user.matchedPartnerName}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 pr-4 text-xs">
                        {user.isActive ? (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-semibold text-slate-700">
                            정상 활성
                          </span>
                        ) : (
                          <span className="rounded-full bg-rose-50 px-2.5 py-0.5 font-semibold text-rose-700 ring-1 ring-rose-200">
                            정지됨
                          </span>
                        )}
                      </td>
                      <td className="py-3.5 text-right">
                        <div className="inline-flex flex-wrap justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              runAction(user, "RESET_VERIFICATION")
                            }
                            disabled={anyBusy || !user.emailVerified}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {isResetBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <MailWarning className="h-3.5 w-3.5 text-amber-600" />
                            )}
                            인증 초기화
                          </button>

                          <button
                            type="button"
                            onClick={() => runAction(user, "UNMATCH")}
                            disabled={
                              anyBusy ||
                              (user.matchingStatus !== "MATCHED" &&
                                !user.matchedPartnerName)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[11px] font-semibold text-amber-800 transition hover:bg-amber-100 disabled:cursor-not-allowed disabled:opacity-40"
                          >
                            {isUnmatchBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : (
                              <Link2Off className="h-3.5 w-3.5" />
                            )}
                            매칭 해제
                          </button>

                          <button
                            type="button"
                            onClick={() => runAction(user, "TOGGLE_ACTIVE")}
                            disabled={anyBusy}
                            className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition disabled:opacity-40 ${
                              user.isActive
                                ? "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100"
                                : "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100"
                            }`}
                          >
                            {isToggleBusy ? (
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                            ) : user.isActive ? (
                              <Ban className="h-3.5 w-3.5" />
                            ) : (
                              <UserCheck className="h-3.5 w-3.5" />
                            )}
                            {user.isActive ? "계정 정지" : "활성화"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
