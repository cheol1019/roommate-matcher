import { NextResponse } from "next/server";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import type { UserRow } from "@/types/database";

export async function requireAdminApi() {
  if (!hasSupabaseEnv()) {
    return {
      ok: false as const,
      response: NextResponse.json(
        {
          message:
            "Supabase 환경변수가 설정되지 않았습니다. .env.local 파일을 확인해 주세요.",
        },
        { status: 500 }
      ),
    };
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { message: "관리자 로그인이 필요합니다." },
        { status: 401 }
      ),
    };
  }

  const { data: profile } = await supabase
    .from("users")
    .select("id, email, name, role, is_active")
    .eq("id", user.id)
    .maybeSingle<Pick<UserRow, "id" | "email" | "name" | "role" | "is_active">>();

  if (!profile || profile.role !== "ADMIN" || !profile.is_active) {
    return {
      ok: false as const,
      response: NextResponse.json(
        { message: "기숙사 관리자 권한이 없는 계정입니다." },
        { status: 403 }
      ),
    };
  }

  const db = process.env.SUPABASE_SERVICE_ROLE_KEY
    ? createSupabaseAdminClient()
    : supabase;

  return {
    ok: true as const,
    adminUser: profile,
    supabase,
    db,
    hasServiceRole: Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY),
  };
}
