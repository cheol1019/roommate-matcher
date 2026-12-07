import type { Metadata } from "next";
import { redirect } from "next/navigation";
import {
  CURRENT_SEMESTER,
  DEFAULT_TRAIT_WEIGHTS,
  getSurveyDeadlineInfo,
} from "@/lib/constants/domain";
import { createSupabaseServerClient, hasSupabaseEnv } from "@/lib/supabase/server";
import { SurveyWizard } from "@/components/survey/SurveyWizard";
import type {
  SurveyQuestionRow,
  SurveyResponseRow,
  UserProfileRow,
  UserWeightRow,
} from "@/types/database";
import type { GenderType, MatchingStatus, TraitWeights } from "@/types/domain";

export const metadata: Metadata = {
  title: "생활 습관 설문 및 가중치 설정 | 동서대 Roommate Matcher",
};

export const dynamic = "force-dynamic";

export default async function StudentSurveyPage() {
  const deadline = getSurveyDeadlineInfo();

  if (!hasSupabaseEnv()) {
    return (
      <div className="rounded-2xl border border-amber-200 bg-amber-50 p-6 text-sm text-amber-900">
        Supabase 환경변수가 설정되지 않았습니다. <code>.env.local</code> 파일을
        먼저 구성해 주세요.
      </div>
    );
  }

  const supabase = await createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login?next=/survey");
  }

  const [
    { data: userRow },
    { data: questions },
    { data: responses },
    { data: weightRow },
    { data: profileRow },
  ] = await Promise.all([
    supabase
      .from("users")
      .select("name, gender, is_smoker, matching_status")
      .eq("id", user.id)
      .maybeSingle<{
        name: string;
        gender: GenderType | null;
        is_smoker: boolean;
        matching_status: MatchingStatus;
      }>(),
    supabase
      .from("survey_questions")
      .select("*")
      .eq("is_active", true)
      .order("display_order", { ascending: true })
      .returns<SurveyQuestionRow[]>(),
    supabase
      .from("survey_responses")
      .select("question_id, selected_value")
      .eq("user_id", user.id)
      .eq("semester", CURRENT_SEMESTER)
      .returns<Pick<SurveyResponseRow, "question_id" | "selected_value">[]>(),
    supabase
      .from("user_weights")
      .select(
        "sleep_weight, clean_weight, noise_weight, active_weight, temp_weight"
      )
      .eq("user_id", user.id)
      .maybeSingle<
        Pick<
          UserWeightRow,
          | "sleep_weight"
          | "clean_weight"
          | "noise_weight"
          | "active_weight"
          | "temp_weight"
        >
      >(),
    supabase
      .from("user_profiles")
      .select("bio")
      .eq("user_id", user.id)
      .eq("semester", CURRENT_SEMESTER)
      .maybeSingle<Pick<UserProfileRow, "bio">>(),
  ]);

  const initialAnswers: Record<string, number> = {};
  (responses ?? []).forEach((item) => {
    initialAnswers[item.question_id] = item.selected_value;
  });

  const initialWeights: TraitWeights = weightRow ?? DEFAULT_TRAIT_WEIGHTS;

  return (
    <SurveyWizard
      userName={userRow?.name ?? "재학생"}
      matchingStatus={userRow?.matching_status ?? "SURVEY_PENDING"}
      deadline={{
        semester: deadline.semester,
        formattedDate: deadline.formattedDate,
        daysRemaining: deadline.daysRemaining,
        isExpired: deadline.isExpired,
      }}
      questions={questions ?? []}
      initialGender={userRow?.gender ?? "MALE"}
      initialIsSmoker={userRow?.is_smoker ?? false}
      initialAnswers={initialAnswers}
      initialWeights={initialWeights}
      initialBio={profileRow?.bio ?? ""}
    />
  );
}
