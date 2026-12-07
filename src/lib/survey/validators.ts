import { z } from "zod";
import { WEIGHT_TOTAL_PERCENT } from "@/lib/constants/domain";

const singleWeightSchema = z
  .number({ invalid_type_error: "가중치는 숫자로 입력해 주세요." })
  .int("가중치는 정수(% 단위)로 입력해 주세요.")
  .min(0, "가중치는 0% 이상이어야 합니다.")
  .max(100, "가중치는 100% 이하이어야 합니다.");

export const surveyWeightsSchema = z
  .object({
    sleep_weight: singleWeightSchema,
    clean_weight: singleWeightSchema,
    noise_weight: singleWeightSchema,
    active_weight: singleWeightSchema,
    temp_weight: singleWeightSchema,
  })
  .refine(
    (w) =>
      w.sleep_weight +
        w.clean_weight +
        w.noise_weight +
        w.active_weight +
        w.temp_weight ===
      WEIGHT_TOTAL_PERCENT,
    {
      message: "5대 성향 영역 가중치(%)의 합계는 반드시 100%여야 합니다.",
    }
  );

export const surveySubmitSchema = z.object({
  gender: z.enum(["MALE", "FEMALE"], {
    errorMap: () => ({ message: "성별을 선택해 주세요." }),
  }),
  isSmoker: z.boolean({
    invalid_type_error: "흡연 여부를 선택해 주세요.",
  }),
  answers: z
    .record(
      z.string().min(1),
      z.number().int("올바른 문항 선택지를 골라 주세요.")
    )
    .refine((obj) => Object.keys(obj).length > 0, {
      message: "모든 생활 습관 설문 문항에 응답해 주세요.",
    }),
  weights: surveyWeightsSchema,
  bio: z
    .string()
    .trim()
    .max(200, "한 줄 자기소개는 200자 이내로 입력해 주세요.")
    .optional()
    .default(""),
});

export type SurveySubmitInput = z.infer<typeof surveySubmitSchema>;
