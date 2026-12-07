"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  BarChart3,
  ClipboardList,
  MessageSquareWarning,
  Users,
  UsersRound,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ADMIN_MENU_ITEMS = [
  {
    href: "/admin/dashboard",
    label: "통계 대시보드",
    shortLabel: "대시보드",
    icon: BarChart3,
  },
  {
    href: "/admin/matching",
    label: "미매칭 일괄 배정",
    shortLabel: "일괄 배정",
    icon: UsersRound,
  },
  {
    href: "/admin/surveys",
    label: "설문 문항 관리",
    shortLabel: "설문 관리",
    icon: ClipboardList,
  },
  {
    href: "/admin/feedbacks",
    label: "피드백 상세 관리",
    shortLabel: "피드백",
    icon: MessageSquareWarning,
  },
  {
    href: "/admin/users",
    label: "계정 관리",
    shortLabel: "계정 관리",
    icon: Users,
  },
];

export function AdminSidebarNav() {
  const pathname = usePathname();

  return (
    <nav className="space-y-1">
      {ADMIN_MENU_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-semibold transition",
              isActive
                ? "bg-rose-600 text-white shadow-xs"
                : "text-slate-300 hover:bg-white/10 hover:text-white"
            )}
          >
            <Icon className="h-4 w-4 shrink-0" />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export function AdminMobileNav() {
  const pathname = usePathname();

  return (
    <nav className="flex items-center gap-1 overflow-x-auto border-t border-slate-800 bg-slate-900 px-4 py-2 lg:hidden">
      {ADMIN_MENU_ITEMS.map((item) => {
        const Icon = item.icon;
        const isActive =
          pathname === item.href || pathname.startsWith(`${item.href}/`);
        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              "inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition",
              isActive
                ? "bg-rose-600 text-white"
                : "text-slate-300 hover:bg-white/10 hover:text-white"
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            <span>{item.shortLabel}</span>
          </Link>
        );
      })}
    </nav>
  );
}
