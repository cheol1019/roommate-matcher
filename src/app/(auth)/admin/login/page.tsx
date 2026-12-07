import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { AdminLoginForm } from "@/components/auth/AdminLoginForm";

export const metadata: Metadata = {
  title: "관리자 코드 로그인 | 동서대 Roommate Matcher",
};

export default function AdminLoginPage() {
  return (
    <AuthShell
      title="기숙사 관리자 로그인"
      subtitle="관리자 계정 정보와 기숙사 행정실 전용 접속 코드를 입력해 주세요."
      badgeText="ADMIN 2단계 보안 인증"
      variant="admin"
    >
      <Suspense
        fallback={
          <div className="py-8 text-center text-sm text-slate-500">
            관리자 인증 화면을 불러오는 중입니다...
          </div>
        }
      >
        <AdminLoginForm />
      </Suspense>
    </AuthShell>
  );
}
