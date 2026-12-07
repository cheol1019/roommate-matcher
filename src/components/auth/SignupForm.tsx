"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  MailCheck,
  RefreshCw,
} from "lucide-react";
import { DSU_EMAIL_DOMAIN } from "@/lib/constants/domain";
import { isDsuEmail } from "@/lib/auth/validators";
import type { GenderType } from "@/types/domain";

export function SignupForm() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [name, setName] = useState("");
  const [studentId, setStudentId] = useState("");
  const [department, setDepartment] = useState("");
  const [gender, setGender] = useState<GenderType>("MALE");
  const [isSmoker, setIsSmoker] = useState(false);

  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});

  const [submittedEmail, setSubmittedEmail] = useState<string | null>(null);
  const [resending, setResending] = useState(false);
  const [resendMessage, setResendMessage] = useState<string | null>(null);

  const emailTrimmed = email.trim().toLowerCase();
  const emailValidDomain =
    emailTrimmed.length > 0 && isDsuEmail(emailTrimmed);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMessage(null);
    setFieldErrors({});

    if (!isDsuEmail(email)) {
      setErrorMessage(
        `동서대학교 재학생 웹메일(${DSU_EMAIL_DOMAIN})만 가입할 수 있습니다.`
      );
      return;
    }

    if (password !== confirmPassword) {
      setErrorMessage("비밀번호와 비밀번호 확인이 일치하지 않습니다.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/auth/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: emailTrimmed,
          password,
          confirmPassword,
          name: name.trim(),
          studentId: studentId.trim(),
          department: department.trim(),
          gender,
          isSmoker,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        setErrorMessage(
          data.message ?? "회원가입 중 오류가 발생했습니다."
        );
        if (data.fieldErrors) {
          setFieldErrors(data.fieldErrors);
        }
        return;
      }

      setSubmittedEmail(data.email ?? emailTrimmed);
    } catch {
      setErrorMessage(
        "네트워크 오류가 발생했습니다. 잠시 후 다시 시도해 주세요."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    if (!submittedEmail) return;
    setResending(true);
    setResendMessage(null);
    setErrorMessage(null);
    try {
      const response = await fetch("/api/auth/resend", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: submittedEmail }),
      });
      const data = await response.json();
      if (!response.ok) {
        setErrorMessage(
          data.message ?? "인증 메일 재발송에 실패했습니다."
        );
        return;
      }
      setResendMessage(data.message);
    } catch {
      setErrorMessage("인증 메일 재발송 중 오류가 발생했습니다.");
    } finally {
      setResending(false);
    }
  };

  if (submittedEmail) {
    return (
      <div className="space-y-5 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200">
          <MailCheck className="h-7 w-7" />
        </div>
        <div className="space-y-1.5">
          <h2 className="text-lg font-bold text-slate-900">
            동서대학교 웹메일 인증을 완료해 주세요
          </h2>
          <p className="text-sm leading-relaxed text-slate-600">
            <span className="font-semibold text-slate-900">
              {submittedEmail}
            </span>{" "}
            주소로 인증 링크를 발송했습니다.
            <br />
            메일함에서 인증 링크를 클릭하면 바로 설문 및 매칭을 시작할 수
            있습니다.
          </p>
        </div>

        {errorMessage && (
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-left text-xs text-rose-800">
            {errorMessage}
          </div>
        )}

        {resendMessage && (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-left text-xs text-emerald-800">
            {resendMessage}
          </div>
        )}

        <div className="flex flex-col gap-2.5 pt-2">
          <button
            type="button"
            onClick={handleResend}
            disabled={resending}
            className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-60"
          >
            <RefreshCw
              className={`h-4 w-4 ${resending ? "animate-spin" : ""}`}
            />
            {resending ? "인증 메일 재발송 중..." : "인증 메일 다시 보내기"}
          </button>
          <Link
            href="/login"
            className="inline-flex w-full items-center justify-center rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-rose-700"
          >
            로그인 화면으로 이동
          </Link>
        </div>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {errorMessage && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* 동서대 웹메일 */}
      <div className="space-y-1">
        <div className="flex items-center justify-between">
          <label
            htmlFor="signup-email"
            className="block text-sm font-medium text-slate-700"
          >
            동서대학교 웹메일 <span className="text-rose-600">*</span>
          </label>
          {emailTrimmed.length > 0 && (
            <span
              className={`inline-flex items-center gap-1 text-xs font-medium ${
                emailValidDomain ? "text-emerald-600" : "text-rose-600"
              }`}
            >
              {emailValidDomain ? (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  인증 가능 도메인
                </>
              ) : (
                `${DSU_EMAIL_DOMAIN} 필수`
              )}
            </span>
          )}
        </div>
        <input
          id="signup-email"
          type="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="20261234@dsu.ac.kr"
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/20"
        />
        {fieldErrors.email?.[0] && (
          <p className="text-xs text-rose-600">{fieldErrors.email[0]}</p>
        )}
      </div>

      {/* 비밀번호 & 확인 */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label
            htmlFor="signup-password"
            className="block text-sm font-medium text-slate-700"
          >
            비밀번호 <span className="text-rose-600">*</span>
          </label>
          <div className="relative">
            <input
              id="signup-password"
              type={showPassword ? "text" : "password"}
              autoComplete="new-password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="영문+숫자 8자 이상"
              className="w-full rounded-xl border border-slate-300 bg-white py-2.5 pr-9 pl-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/20"
            />
            <button
              type="button"
              onClick={() => setShowPassword((prev) => !prev)}
              aria-label={showPassword ? "비밀번호 숨기기" : "비밀번호 보기"}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              {showPassword ? (
                <EyeOff className="h-4 w-4" />
              ) : (
                <Eye className="h-4 w-4" />
              )}
            </button>
          </div>
          {fieldErrors.password?.[0] && (
            <p className="text-xs text-rose-600">{fieldErrors.password[0]}</p>
          )}
        </div>

        <div className="space-y-1">
          <label
            htmlFor="signup-confirm-password"
            className="block text-sm font-medium text-slate-700"
          >
            비밀번호 확인 <span className="text-rose-600">*</span>
          </label>
          <input
            id="signup-confirm-password"
            type={showPassword ? "text" : "password"}
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            placeholder="비밀번호 재입력"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/20"
          />
          {fieldErrors.confirmPassword?.[0] && (
            <p className="text-xs text-rose-600">
              {fieldErrors.confirmPassword[0]}
            </p>
          )}
        </div>
      </div>

      {/* 이름 / 학번 */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <label
            htmlFor="signup-name"
            className="block text-sm font-medium text-slate-700"
          >
            이름 <span className="text-rose-600">*</span>
          </label>
          <input
            id="signup-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="홍길동"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/20"
          />
          {fieldErrors.name?.[0] && (
            <p className="text-xs text-rose-600">{fieldErrors.name[0]}</p>
          )}
        </div>

        <div className="space-y-1">
          <label
            htmlFor="signup-student-id"
            className="block text-sm font-medium text-slate-700"
          >
            학번 <span className="text-rose-600">*</span>
          </label>
          <input
            id="signup-student-id"
            type="text"
            inputMode="numeric"
            required
            value={studentId}
            onChange={(e) => setStudentId(e.target.value.replace(/\D/g, ""))}
            placeholder="20261234"
            className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/20"
          />
          {fieldErrors.studentId?.[0] && (
            <p className="text-xs text-rose-600">{fieldErrors.studentId[0]}</p>
          )}
        </div>
      </div>

      {/* 학과 */}
      <div className="space-y-1">
        <label
          htmlFor="signup-department"
          className="block text-sm font-medium text-slate-700"
        >
          학과(부) <span className="text-rose-600">*</span>
        </label>
        <input
          id="signup-department"
          type="text"
          required
          value={department}
          onChange={(e) => setDepartment(e.target.value)}
          placeholder="예: 소프트웨어학과"
          className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-600 focus:outline-none focus:ring-2 focus:ring-rose-600/20"
        />
        {fieldErrors.department?.[0] && (
          <p className="text-xs text-rose-600">{fieldErrors.department[0]}</p>
        )}
      </div>

      {/* 하드 필터 필수 정보 (성별 + 흡연 여부) */}
      <div className="space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-4">
        <div>
          <p className="text-xs font-semibold text-slate-800">
            매칭 필수 조건 (하드 필터)
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            성별과 흡연 여부가 일치하는 재학생만 추천 후보에 포함됩니다.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">
              성별 <span className="text-rose-600">*</span>
            </span>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { value: "MALE", label: "남성" },
                  { value: "FEMALE", label: "여성" },
                ] as const
              ).map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setGender(option.value)}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                    gender === option.value
                      ? "border-rose-600 bg-rose-50 text-rose-700"
                      : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="block text-xs font-medium text-slate-700">
              흡연 여부 <span className="text-rose-600">*</span>
            </span>
            <div className="grid grid-cols-2 gap-2">
              {[
                { value: false, label: "비흡연" },
                { value: true, label: "흡연" },
              ].map((option) => (
                <button
                  key={String(option.value)}
                  type="button"
                  onClick={() => setIsSmoker(option.value)}
                  className={`rounded-lg border px-3 py-2 text-xs font-semibold transition ${
                    isSmoker === option.value
                      ? "border-rose-600 bg-rose-50 text-rose-700"
                      : "border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <button
        type="submit"
        disabled={loading}
        className="flex w-full items-center justify-center gap-2 rounded-xl bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition hover:bg-rose-700 disabled:cursor-not-allowed disabled:opacity-60"
      >
        {loading && <Loader2 className="h-4 w-4 animate-spin" />}
        {loading ? "인증 메일 발송 중..." : "웹메일 인증 메일 발송 및 가입"}
      </button>

      <p className="border-t border-slate-100 pt-4 text-center text-sm text-slate-600">
        이미 가입하셨나요?{" "}
        <Link
          href="/login"
          className="font-semibold text-rose-600 hover:text-rose-700 hover:underline"
        >
          로그인하기
        </Link>
      </p>
    </form>
  );
}
