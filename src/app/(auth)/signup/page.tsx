import type { Metadata } from "next";
import { AuthShell } from "@/components/auth/AuthShell";
import { SignupForm } from "@/components/auth/SignupForm";

export const metadata: Metadata = {
  title: "웹메일 인증 회원가입 | 동서대 Roommate Matcher",
};

export default function SignupPage() {
  return (
    <AuthShell
      title="웹메일 인증 회원가입"
      subtitle="동서대학교 재학생 웹메일(@dsu.ac.kr) 인증과 기본 매칭 조건을 입력해 주세요."
      badgeText="@dsu.ac.kr 본인 인증"
      variant="student"
    >
      <SignupForm />
    </AuthShell>
  );
}
