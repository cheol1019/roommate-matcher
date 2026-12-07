import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

type CookieToSet = {
  name: string;
  value: string;
  options: CookieOptions;
};
import {
  ADMIN_PROTECTED_PREFIX,
  STUDENT_PROTECTED_PREFIXES,
} from "@/lib/constants/domain";
import type { MatchingStatus, UserRole } from "@/types/domain";

const AUTH_PAGES = ["/login", "/signup", "/admin/login"];

function isStudentProtectedPath(pathname: string): boolean {
  return STUDENT_PROTECTED_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  );
}

function isAdminProtectedPath(pathname: string): boolean {
  if (pathname === "/admin/login") {
    return false;
  }
  return (
    pathname === ADMIN_PROTECTED_PREFIX ||
    pathname.startsWith(`${ADMIN_PROTECTED_PREFIX}/`)
  );
}

function isAuthPage(pathname: string): boolean {
  return AUTH_PAGES.includes(pathname);
}

function redirectWithCookies(
  request: NextRequest,
  supabaseResponse: NextResponse,
  destination: string
): NextResponse {
  const url = request.nextUrl.clone();
  const [pathPart, queryPart] = destination.split("?");
  url.pathname = pathPart;
  url.search = queryPart ? `?${queryPart}` : "";

  const redirectResponse = NextResponse.redirect(url);
  supabaseResponse.cookies.getAll().forEach((cookie) => {
    redirectResponse.cookies.set(cookie);
  });
  return redirectResponse;
}

export async function updateSessionAndGuard(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  const pathname = request.nextUrl.pathname;

  // 환경변수 미설정 초기 개발 상태에서는 공개 페이지 진입을 막지 않고, 보호 경로만 로그인으로 유도
  if (!supabaseUrl || !supabaseAnonKey) {
    if (isAdminProtectedPath(pathname)) {
      return redirectWithCookies(
        request,
        supabaseResponse,
        `/admin/login?next=${encodeURIComponent(pathname)}`
      );
    }
    if (isStudentProtectedPath(pathname)) {
      return redirectWithCookies(
        request,
        supabaseResponse,
        `/login?next=${encodeURIComponent(pathname)}`
      );
    }
    return supabaseResponse;
  }

  const supabase = createServerClient(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: CookieToSet[]) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // 1. 비인증 사용자 접근 제어
  if (!user) {
    if (isAdminProtectedPath(pathname)) {
      return redirectWithCookies(
        request,
        supabaseResponse,
        `/admin/login?next=${encodeURIComponent(pathname)}`
      );
    }
    if (isStudentProtectedPath(pathname)) {
      return redirectWithCookies(
        request,
        supabaseResponse,
        `/login?next=${encodeURIComponent(pathname)}`
      );
    }
    return supabaseResponse;
  }

  // 2. 인증된 사용자의 역할·활성·이메일 인증 상태 조회
  const { data: profile } = await supabase
    .from("users")
    .select("role, matching_status, email_verified, is_active")
    .eq("id", user.id)
    .maybeSingle<{
      role: UserRole;
      matching_status: MatchingStatus;
      email_verified: boolean;
      is_active: boolean;
    }>();

  const role: UserRole =
    profile?.role ??
    (user.user_metadata?.role === "ADMIN" ? "ADMIN" : "STUDENT");
  const isActive = profile?.is_active ?? true;
  const isEmailVerified = profile
    ? profile.email_verified
    : Boolean(user.email_confirmed_at);
  const matchingStatus: MatchingStatus =
    profile?.matching_status ?? "SURVEY_PENDING";

  // 비활성 계정 차단
  if (!isActive) {
    await supabase.auth.signOut();
    if (pathname !== "/login") {
      return redirectWithCookies(
        request,
        supabaseResponse,
        "/login?error=account_inactive"
      );
    }
    return supabaseResponse;
  }

  // 학생 계정이 웹메일 인증을 완료하지 않은 경우 보호 경로 차단
  if (role === "STUDENT" && !isEmailVerified) {
    if (isStudentProtectedPath(pathname) || isAdminProtectedPath(pathname)) {
      return redirectWithCookies(
        request,
        supabaseResponse,
        "/login?error=email_unverified"
      );
    }
    return supabaseResponse;
  }

  // 3. 이미 인증된 사용자가 로그인/회원가입 페이지 접근 시 역할별 홈으로 리다이렉트
  if (isAuthPage(pathname)) {
    if (role === "ADMIN") {
      return redirectWithCookies(request, supabaseResponse, "/admin/dashboard");
    }
    const studentHome =
      matchingStatus === "SURVEY_PENDING" ? "/survey" : "/dashboard";
    return redirectWithCookies(request, supabaseResponse, studentHome);
  }

  // 4. 역할 기반 접근 제어 (RBAC)
  if (role === "STUDENT" && isAdminProtectedPath(pathname)) {
    return redirectWithCookies(request, supabaseResponse, "/dashboard");
  }

  if (role === "ADMIN" && isStudentProtectedPath(pathname)) {
    return redirectWithCookies(request, supabaseResponse, "/admin/dashboard");
  }

  return supabaseResponse;
}
