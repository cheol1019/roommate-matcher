import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { AdminLoginForm } from "@/components/auth/AdminLoginForm";

export const metadata: Metadata = {
  title: "관리자 로그인 | 동서대 Roommate Matcher",
};

export default function AdminLoginPage() {
  return (
    <AuthShell
      title="기숙사 관리자 로그인"
      subtitle="기숙사 관리자 계정의 아이디(이메일)와 비밀번호를 입력해 주세요."
      badgeText="ADMIN 전용 로그인"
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
