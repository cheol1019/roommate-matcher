import Link from "next/link";
import type { ReactNode } from "react";
import { Building2 } from "lucide-react";
import { LogoutButton } from "@/components/common/LogoutButton";

const STUDENT_NAV = [
  { href: "/dashboard", label: "매칭 대시보드" },
  { href: "/survey", label: "설문·가중치" },
  { href: "/requests", label: "신청 현황" },
  { href: "/reviews", label: "룸메이트 리뷰" },
  { href: "/feedback", label: "오류 제보" },
];

export default function StudentLayout({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link
            href="/dashboard"
            className="inline-flex items-center gap-2 text-sm font-bold text-slate-900"
          >
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-600 text-white">
              <Building2 className="h-4 w-4" />
            </span>
            <span>DSU Roommate Matcher</span>
          </Link>

          <nav className="hidden items-center gap-1 md:flex">
            {STUDENT_NAV.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
              >
                {item.label}
              </Link>
            ))}
          </nav>

          <LogoutButton redirectTo="/login" />
        </div>

        {/* 모바일 하단 보조 네비게이션 */}
        <nav className="flex items-center gap-1 overflow-x-auto border-t border-slate-100 px-4 py-2 md:hidden">
          {STUDENT_NAV.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="shrink-0 rounded-lg px-2.5 py-1 text-xs font-semibold text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">{children}</main>
    </div>
  );
}
