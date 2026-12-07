import { Suspense } from "react";
import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { LoginForm } from "@/components/auth/LoginForm";

export const metadata: Metadata = {
  title: "재학생 로그인 | 동서대 Roommate Matcher",
};

export default function LoginPage() {
  return (
    <AuthShell
      title="재학생 로그인"
      subtitle="동서대학교 웹메일(@dsu.ac.kr)로 로그인하고 맞춤형 룸메이트를 확인하세요."
      badgeText="동서대학교 재학생 전용"
      variant="student"
    >
      <Suspense
        fallback={
          <div className="py-8 text-center text-sm text-slate-500">
            로그인 화면을 불러오는 중입니다...
          </div>
        }
      >
        <LoginForm />
      </Suspense>
    </AuthShell>
  );
}
