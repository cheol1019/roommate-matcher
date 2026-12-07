"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Mail,
  RefreshCw,
} from "lucide-react";
import { DSU_EMAIL_DOMAIN } from "@/lib/constants/domain";
import { isDsuEmail } from "@/lib/auth/validators";

const QUERY_ERROR_MESSAGES: Record<string, string> = {
  email_unverified:
    "동서대학교 웹메일 인증이 완료되지 않았습니다. 받은편지함의 인증 링크를 먼저 클릭해 주세요.",
  account_inactive:
    "비활성화된 계정입니다. 기숙사 행정실 관리자에게 문의해 주세요.",
  verification_failed:
    "이메일 인증 링크가 만료되었거나 유효하지 않습니다. 인증 메일을 다시 발송해 주세요.",
  env_missing:
    "Supabase 환경변수가 설정되지 않았습니다. .env.local 설정을 확인해 주세요.",
};

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = searchParams.get("next");
  const queryError = searchParams.get("error");
  const verifiedParam = searchParams.get("verified");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    queryError ? QUERY_ERROR_MESSAGES[queryError] ?? null : null
  );
  const [needsVerification, setNeedsVerification] = useState(
    queryError === "email_unverified" || queryError === "verification_failed"
  );
  const [resending, setResending] = useState(false);
  const [resendFeedback, setResendFeedback] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setResendFeedback(null);

    if (!isDsuEmail(email)) {
      setErrorMessage(
        `동서대학교 재학생 웹메일(${DSU_EMAIL_DOMAIN}) 주소로 로그인해 주세요.`
      );
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          password,
          next: nextPath,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setErrorMessage(
          data.message ?? "로그인에 실패했습니다. 입력 정보를 확인해 주세요."
        );
        if (data.code === "EMAIL_NOT_VERIFIED") {
          setNeedsVerification(true);
        }
        return;
      }

      router.push(data.redirectTo ?? "/dashboard");
      router.refresh();
    } catch {
      setErrorMessage(
        "네트워크 오류가 발생했습니다. 연결 상태를 확인한 뒤 다시 시도해 주세요."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    setResendFeedback(null);
    if (!isDsuEmail(email)) {
      setErrorMessage(
        `인증 메일을 재발송할 동서대학교 웹메일(${DSU_EMAIL_DOMAIN})을 먼저 입력해 주세요.`
      );
      return;
    }

    setResending(true);
    try {
      const response = await fetch("/api/auth/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      const data = await response.json();
      if (!response.ok) {
        setErrorMessage(
          data.message ?? "인증 메일 재발송에 실패했습니다."
        );
        return;
      }
      setErrorMessage(null);
      setResendFeedback(data.message);
    } catch {
      setErrorMessage("인증 메일 재발송 요청 중 오류가 발생했습니다.");
    } finally {
      setResending(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {verifiedParam === "1" && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>웹메일 인증이 완료되었습니다. 로그인해 주세요.</span>
        </div>
      )}

      {errorMessage && (
        <div className="space-y-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
          <div className="flex items-start gap-2">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
            <span>{errorMessage}</span>
          </div>
          {needsVerification && (
            <button
              type="button"
              onClick={handleResendVerification}
              disabled={resending}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-semibold text-rose-700 shadow-xs ring-1 ring-rose-200 transition hover:bg-rose-100 disabled:opacity-60"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${resending ? "animate-spin" : ""}`}
              />
              {resending ? "재발송 중..." : "인증 메일 재발송"}
            </button>
          )}
        </div>
      )}

      {resendFeedback && (
        <div className="flex items-start gap-2.5 rounded-xl border border-emerald-200 bg-emerald-50 p-3.5 text-sm text-emerald-800">
          <Mail className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
          <span>{resendFeedback}</span>
        </div>
      )}

      <div className="space-y-1.5">
        <label
          htmlFor="student-email"
          className="block text-sm font-medium text-slate-700"
        >
          동서대학교 웹메일
        </label>
        <input
          id="student-email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="20261234@dsu.ac.kr"
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/20"
        />
      </div>

      <div className="space-y-1.5">
        <label
          htmlFor="student-password"
          className="block text-sm font-medium text-slate-700"
        >
          비밀번호
        </label>
        <div className="relative">
          <input
            id="student-password"
            type={showPassword ? "text" : "password"}
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="비밀번호를 입력하세요"
            className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-10 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/20"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "비밀번호 숨기기" : "비밀번호 보기"}
            className="absolute top-1/2 right-3 -translate-y-1/2 text-slate-400 hover:text-slate-600"
          >
            {showPassword ? (
              <EyeOff className="h-4 w-4" />
            ) : (
              <Eye className="h-4 w-4" />
            )}
          </button>
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        {loading ? "로그인 중..." : "재학생 로그인"}
      </button>

      <div className="flex flex-col gap-2 border-t border-slate-100 pt-4 text-center text-sm text-slate-600">
        <p>
          아직 계정이 없으신가요?{" "}
          <Link
            href="/signup"
            className="font-semibold text-rose-600 hover:text-rose-700 hover:underline"
          >
            웹메일 인증 회원가입
          </Link>
        </p>
        <p className="text-xs text-slate-500">
          기숙사 행정실 담당자이신가요?{" "}
          <Link
            href="/admin/login"
            className="font-medium text-slate-700 underline-offset-2 hover:text-slate-900 hover:underline"
          >
            관리자 코드 로그인
          </Link>
        </p>
      </div>
    </form>
  );
}
