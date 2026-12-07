import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "동서대 Roommate Matcher | AI 생활습관 맞춤형 기숙사 룸메이트 매칭",
  description:
    "동서대학교(@dsu.ac.kr) 기숙사 입사 재학생을 위한 AI 5대 생활습관 분석 기반 룸메이트 매칭 서비스",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="ko">
      <body className="min-h-screen bg-slate-50 text-slate-900 antialiased">
        {children}
      </body>
    </html>
  );
}
