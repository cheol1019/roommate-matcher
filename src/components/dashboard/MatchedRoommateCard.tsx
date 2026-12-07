import Link from "next/link";
import {
  CheckCircle2,
  DoorClosed,
  Mail,
  MessageSquareHeart,
  Radar,
  Sparkles,
} from "lucide-react";
import { GENDER_LABELS } from "@/lib/constants/domain";
import { formatStudentYearBadge } from "@/lib/domain/matching";
import type { GenderType, MatchType } from "@/types/domain";

interface MatchedRoommateCardProps {
  semester: string;
  partner: {
    id: string;
    name: string;
    email: string;
    department: string | null;
    studentId: string | null;
    gender: GenderType | null;
    isSmoker: boolean;
    bio: string | null;
  };
  matchInfo: {
    compatibilityScore: number | null;
    roomNumber: string | null;
    matchType: MatchType;
    matchedAt: string;
  };
}

export function MatchedRoommateCard({
  semester,
  partner,
  matchInfo,
}: MatchedRoommateCardProps) {
  const yearBadge = formatStudentYearBadge(partner.studentId);
  const formattedMatchedAt = new Intl.DateTimeFormat("ko-KR", {
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "Asia/Seoul",
  }).format(new Date(matchInfo.matchedAt));

  return (
    <section className="overflow-hidden rounded-2xl border border-emerald-200 bg-gradient-to-br from-emerald-950 via-slate-900 to-slate-900 p-6 text-white shadow-sm">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 text-xs font-semibold text-emerald-200 ring-1 ring-emerald-400/30">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {semester}학기 룸메이트 매칭 확정
            </span>
            <span className="rounded-full bg-white/10 px-2.5 py-1 text-xs font-medium text-slate-200">
              {matchInfo.matchType === "ADMIN_BATCH"
                ? "관리자 일괄 배정"
                : "학생 상호 수락 매칭"}
            </span>
          </div>

          <div>
            <h2 className="text-2xl font-bold tracking-tight">
              확정된 룸메이트: {partner.name}님
            </h2>
            <p className="mt-1 text-sm text-slate-300">
              {[
                partner.department,
                yearBadge,
                partner.gender ? GENDER_LABELS[partner.gender] : null,
                partner.isSmoker ? "흡연" : "비흡연",
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
            <span className="inline-flex items-center gap-1.5">
              <Mail className="h-3.5 w-3.5 text-emerald-400" />
              {partner.email}
            </span>
            <span className="inline-flex items-center gap-1.5">
              <DoorClosed className="h-3.5 w-3.5 text-emerald-400" />
              배정 호실:{" "}
              <strong className="text-white">
                {matchInfo.roomNumber ?? "호실 배정 예정"}
              </strong>
            </span>
            {matchInfo.compatibilityScore !== null && (
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5 text-emerald-400" />
                매칭 적합도:{" "}
                <strong className="text-emerald-300">
                  {Number(matchInfo.compatibilityScore).toFixed(1)}%
                </strong>
              </span>
            )}
            <span className="text-slate-400">확정일: {formattedMatchedAt}</span>
          </div>

          {partner.bio && (
            <p className="max-w-2xl rounded-xl bg-white/5 px-3.5 py-2.5 text-xs leading-relaxed text-slate-200 ring-1 ring-white/10">
              “{partner.bio}”
            </p>
          )}
        </div>

        <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col">
          <Link
            href={`/compare/${partner.id}`}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-slate-900 transition hover:bg-slate-100"
          >
            <Radar className="h-4 w-4 text-rose-600" />
            룸메이트 성향 비교
          </Link>
          <Link
            href="/reviews"
            className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-emerald-500"
          >
            <MessageSquareHeart className="h-4 w-4" />
            룸메이트 리뷰 작성
          </Link>
        </div>
      </div>
    </section>
  );
}
