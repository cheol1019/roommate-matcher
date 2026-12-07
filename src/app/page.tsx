import Link from "next/link";
import { redirect } from "next/navigation";
import {
  ArrowRight,
  Building2,
  MailCheck,
  Radar,
  ShieldCheck,
  SlidersHorizontal,
} from "lucide-react";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import { TRAIT_METADATA, TRAIT_ORDER } from "@/lib/constants/domain";
import type { MatchingStatus, UserRole } from "@/types/domain";

export default async function HomePage() {
  if (hasSupabaseEnv()) {
    const supabase = await createSupabaseServerClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (user) {
      const { data: profile } = await supabase
        .from("users")
        .select("role, matching_status, email_verified")
        .eq("id", user.id)
        .maybeSingle<{
          role: UserRole;
          matching_status: MatchingStatus;
          email_verified: boolean;
        }>();

      if (profile?.role === "ADMIN") {
        redirect("/admin/dashboard");
      }
      if (user.email_confirmed_at || profile?.email_verified) {
        redirect(
          profile?.matching_status === "SURVEY_PENDING"
            ? "/survey"
            : "/dashboard"
        );
      }
    }
  }

  return (
    <div className="min-h-screen bg-slate-50">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-600 text-white">
              <Building2 className="h-5 w-5" />
            </span>
            <div>
              <p className="text-sm font-bold text-slate-900">
                DSU Roommate Matcher
              </p>
              <p className="text-xs text-slate-500">
                동서대학교 기숙사 AI 룸메이트 매칭
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Link
              href="/admin/login"
              className="rounded-lg px-3 py-1.5 text-xs font-medium text-slate-600 transition hover:bg-slate-100 hover:text-slate-900"
            >
              관리자 로그인
            </Link>
            <Link
              href="/login"
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50"
            >
              로그인
            </Link>
            <Link
              href="/signup"
              className="rounded-lg bg-rose-600 px-3.5 py-1.5 text-sm font-semibold text-white transition hover:bg-rose-700"
            >
              회원가입
            </Link>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-16 sm:px-6 lg:py-24">
        <div className="mx-auto max-w-3xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-50 px-3.5 py-1 text-xs font-semibold text-rose-700 ring-1 ring-rose-200">
            <MailCheck className="h-3.5 w-3.5" />
            동서대학교(@dsu.ac.kr) 기숙사 입사 재학생 전용
          </span>
          <h1 className="mt-5 text-3xl font-bold tracking-tight text-slate-900 sm:text-5xl sm:leading-tight">
            나와 생활 리듬이 꼭 맞는
            <br />
            <span className="text-rose-600">AI 맞춤형 기숙사 룸메이트</span>
          </h1>
          <p className="mt-5 text-base leading-relaxed text-slate-600 sm:text-lg">
            성별·흡연 여부 하드 필터를 기본으로, 수면·청결·소음·활동시간·냉난방
            5대 성향 영역과 나만의 100% 가중치를 반영해 적합도 TOP 3 룸메이트를
            추천합니다.
          </p>

          <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              href="/signup"
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-6 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-rose-700 sm:w-auto"
            >
              웹메일 인증하고 시작하기
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              href="/login"
              className="inline-flex w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 transition hover:bg-slate-100 sm:w-auto"
            >
              이미 계정이 있어요 (로그인)
            </Link>
          </div>
        </div>

        <section className="mt-16 grid grid-cols-1 gap-5 md:grid-cols-3">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-rose-50 text-rose-600">
              <ShieldCheck className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-bold text-slate-900">
              웹메일 인증 & 하드 필터
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              @dsu.ac.kr 재학생 인증을 거친 입사 예정자만 참여하며, 성별과 흡연
              여부가 일치하는 후보만 추천합니다.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-slate-100 text-slate-800">
              <SlidersHorizontal className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-bold text-slate-900">
              5대 영역 100% 맞춤 가중치
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              수면·청결·소음·활동시간·냉난방 5개 영역의 중요도를 합계 100%로
              직접 설정해 나에게 중요한 기준을 우선 반영합니다.
            </p>
          </div>

          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <Radar className="h-5 w-5" />
            </div>
            <h2 className="mt-4 text-base font-bold text-slate-900">
              직전 학기 리뷰 보정 & 레이더 비교
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              본인 설문 원점수(70%)와 직전 학기 룸메이트 평점(30%)을 반영해
              레이더 차트로 객관적인 성향 비교를 제공합니다.
            </p>
          </div>
        </section>

        <section className="mt-10 rounded-2xl border border-slate-200 bg-white p-6">
          <h3 className="text-sm font-bold text-slate-900">
            5대 핵심 생활습관 평가 영역
          </h3>
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {TRAIT_ORDER.map((key) => {
              const trait = TRAIT_METADATA[key];
              return (
                <div
                  key={trait.key}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-3.5"
                >
                  <p className="text-sm font-bold text-slate-900">
                    {trait.label}
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-600">
                    {trait.description}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}
