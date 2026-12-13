import Link from "next/link";
import { Building2, CheckCircle2, ShieldCheck, Sparkles } from "lucide-react";
import type { ReactNode } from "react";

interface AuthShellProps {
  title: string;
  subtitle: string;
  badgeText?: string;
  variant?: "student" | "admin";
  children: ReactNode;
}

export function AuthShell({
  title,
  subtitle,
  badgeText = "동서대학교 재학생 전용",
  variant = "student",
  children,
}: AuthShellProps) {
  const isAdmin = variant === "admin";

  return (
    <div className="min-h-screen bg-slate-50 lg:grid lg:grid-cols-12">
      {/* 좌측 브랜딩/안내 패널 */}
      <aside
        className={
          isAdmin
            ? "hidden flex-col justify-between bg-slate-900 p-10 text-white lg:col-span-5 lg:flex"
            : "hidden flex-col justify-between bg-gradient-to-br from-slate-900 via-slate-900 to-rose-950 p-10 text-white lg:col-span-5 lg:flex"
        }
      >
        <div>
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 text-lg font-bold tracking-tight text-white"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-600 text-white shadow-sm">
              <Building2 className="h-5 w-5" />
            </span>
            <span>DSU Roommate Matcher</span>
          </Link>

          <div className="mt-12 space-y-4">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-rose-200 ring-1 ring-white/15">
              {isAdmin ? (
                <ShieldCheck className="h-3.5 w-3.5" />
              ) : (
                <Sparkles className="h-3.5 w-3.5" />
              )}
              {badgeText}
            </span>
            <h2 className="text-3xl font-bold leading-snug tracking-tight">
              {isAdmin
                ? "동서대학교 기숙사 룸메이트 매칭 관리자 콘솔"
                : "생활습관 데이터로 찾는 나만의 기숙사 룸메이트"}
            </h2>
            <p className="text-sm leading-relaxed text-slate-300">
              {isAdmin
                ? "기숙사 매칭 현황 통계, 5대 성향 설문 관리, 미매칭자 일괄 배정 및 오류 제보 처리를 안전하게 수행할 수 있습니다."
                : "동서대학교 웹메일(@dsu.ac.kr) 인증을 통해 안전하게 가입하고, 수면·청결·소음·활동시간·냉난방 5대 영역 분석으로 최적의 룸메이트를 추천받으세요."}
            </p>
          </div>
        </div>

        <div className="space-y-3 border-t border-white/10 pt-6 text-sm text-slate-300">
          {isAdmin ? (
            <>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>관리자(ADMIN) 권한 검증 기반 보안 콘솔 접근</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
                <span>학기별 매칭 통계·설문 관리·미매칭자 일괄 배정 지원</span>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>동서대학교 재학생 웹메일(@dsu.ac.kr) 본인 인증 필수</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>성별·흡연 여부 하드 필터 + 5대 영역 100% 가중치 매칭</span>
              </div>
              <div className="flex items-start gap-2.5">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-rose-400" />
                <span>직전 학기 룸메이트 리뷰 보정 및 AI 적합도 TOP 3 추천</span>
              </div>
            </>
          )}
        </div>
      </aside>

      {/* 우측 폼 영역 */}
      <main className="flex min-h-screen flex-col items-center justify-center px-4 py-10 sm:px-6 lg:col-span-7 lg:px-12">
        <div className="w-full max-w-md">
          <div className="mb-6 flex items-center justify-between lg:hidden">
            <Link
              href="/"
              className="inline-flex items-center gap-2 text-base font-bold text-slate-900"
            >
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-600 text-white">
                <Building2 className="h-4 w-4" />
              </span>
              DSU Roommate Matcher
            </Link>
            <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-medium text-slate-700">
              {badgeText}
            </span>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
            <div className="mb-6">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900">
                {title}
              </h1>
              <p className="mt-1.5 text-sm text-slate-600">{subtitle}</p>
            </div>
            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
