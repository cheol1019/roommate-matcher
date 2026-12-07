import Link from "next/link";
import type { ReactNode } from "react";
import { ShieldCheck } from "lucide-react";
import { CURRENT_SEMESTER } from "@/lib/constants/domain";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import { AdminMobileNav, AdminSidebarNav } from "@/components/admin/AdminNav";
import { LogoutButton } from "@/components/common/LogoutButton";

export default async function AdminLayout({
  children,
}: {
  children: ReactNode;
}) {
  let adminName = "기숙사 관리자";
  let adminEmail = "";

  if (hasSupabaseEnv()) {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data: profile } = await supabase
        .from("users")
        .select("name, email")
        .eq("id", user.id)
        .maybeSingle<{ name: string; email: string }>();

      if (profile) {
        adminName = profile.name;
        adminEmail = profile.email;
      }
    }
  }

  return (
    <div className="min-h-screen bg-slate-100 lg:flex">
      {/* 데스크톱 좌측 사이드바 */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-slate-800 bg-slate-900 p-5 text-white lg:sticky lg:top-0 lg:flex lg:h-screen">
        <div className="space-y-6">
          <Link
            href="/admin/dashboard"
            className="flex items-center gap-2.5 px-1"
          >
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-600 text-white shadow-xs">
              <ShieldCheck className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-bold leading-tight text-white">
                DSU 기숙사 관리자
              </p>
              <p className="text-[11px] text-slate-400">
                {CURRENT_SEMESTER}학기 매칭 콘솔
              </p>
            </div>
          </Link>

          <AdminSidebarNav />
        </div>

        <div className="space-y-3 border-t border-slate-800 pt-4">
          <div className="rounded-xl bg-slate-800/80 px-3 py-2.5">
            <p className="text-xs font-bold text-white">{adminName}</p>
            {adminEmail && (
              <p className="mt-0.5 truncate text-[11px] text-slate-400">
                {adminEmail}
              </p>
            )}
          </div>
          <LogoutButton
            redirectTo="/admin/login"
            className="w-full justify-center border-slate-700 bg-slate-800 text-slate-100 hover:bg-slate-700"
          />
        </div>
      </aside>

      {/* 우측 상단바 + 메인 콘텐츠 */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white">
          <div className="flex items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
            <div className="flex items-center gap-2.5">
              <Link
                href="/admin/dashboard"
                className="flex items-center gap-2 text-sm font-bold text-slate-900 lg:hidden"
              >
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-600 text-white">
                  <ShieldCheck className="h-4 w-4" />
                </span>
                <span>DSU 관리자</span>
              </Link>
              <span className="hidden rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700 lg:inline-flex">
                동서대학교 기숙사 행정실 · {CURRENT_SEMESTER}학기 운영 중
              </span>
            </div>

            <div className="flex items-center gap-3">
              <span className="hidden text-xs font-medium text-slate-500 sm:inline">
                {adminName}님
              </span>
              <LogoutButton
                redirectTo="/admin/login"
                className="lg:hidden"
              />
            </div>
          </div>

          <AdminMobileNav />
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-7 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
