import { NextResponse } from "next/server";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";

export async function POST() {
  try {
    if (hasSupabaseEnv()) {
      const supabase = await createSupabaseServerClient();
      await supabase.auth.signOut();
    }

    return NextResponse.json({ message: "로그아웃되었습니다." }, { status: 200 });
  } catch {
    return NextResponse.json(
      { message: "로그아웃 처리 중 오류가 발생했습니다." },
      { status: 500 }
    );
  }
}
