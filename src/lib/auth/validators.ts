import { z } from "zod";
import { DSU_EMAIL_DOMAIN } from "@/lib/constants/domain";

export function isDsuEmail(email: string): boolean {
  const normalized = email.trim().toLowerCase();
  return /^[^@\s]+@dsu\.ac\.kr$/.test(normalized);
}

export const dsuEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .min(1, "동서대학교 웹메일을 입력해 주세요.")
  .email("올바른 이메일 형식을 입력해 주세요.")
  .refine(
    (value) => value.endsWith(DSU_EMAIL_DOMAIN),
    `동서대학교 재학생 웹메일(${DSU_EMAIL_DOMAIN})만 사용할 수 있습니다.`
  );

export const signupSchema = z
  .object({
    email: dsuEmailSchema,
    password: z
      .string()
      .min(8, "비밀번호는 8자 이상이어야 합니다.")
      .max(72, "비밀번호는 72자 이하로 입력해 주세요.")
      .regex(
        /^(?=.*[A-Za-z])(?=.*\d).+$/,
        "비밀번호는 영문과 숫자를 각각 1자 이상 포함해야 합니다."
      ),
    confirmPassword: z.string().min(1, "비밀번호 확인을 입력해 주세요."),
    name: z
      .string()
      .trim()
      .min(2, "이름은 2자 이상 입력해 주세요.")
      .max(30, "이름은 30자 이하로 입력해 주세요."),
    studentId: z
      .string()
      .trim()
      .regex(/^\d{6,10}$/, "학번은 숫자 6~10자리로 입력해 주세요."),
    department: z
      .string()
      .trim()
      .min(2, "학과명을 2자 이상 입력해 주세요.")
      .max(50, "학과명은 50자 이하로 입력해 주세요."),
    gender: z.enum(["MALE", "FEMALE"], {
      errorMap: () => ({ message: "성별을 선택해 주세요." }),
    }),
    isSmoker: z.boolean(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "비밀번호와 비밀번호 확인이 일치하지 않습니다.",
    path: ["confirmPassword"],
  });

export const studentLoginSchema = z.object({
  email: dsuEmailSchema,
  password: z.string().min(1, "비밀번호를 입력해 주세요."),
});

export const adminLoginSchema = z.object({
  email: z
    .string()
    .trim()
    .toLowerCase()
    .min(1, "관리자 이메일을 입력해 주세요.")
    .email("올바른 이메일 형식을 입력해 주세요."),
  password: z.string().min(1, "비밀번호를 입력해 주세요."),
  adminCode: z
    .string()
    .trim()
    .min(1, "관리자 전용 인증 코드를 입력해 주세요."),
});

export const resendVerificationSchema = z.object({
  email: dsuEmailSchema,
});

export type SignupInput = z.infer<typeof signupSchema>;
export type StudentLoginInput = z.infer<typeof studentLoginSchema>;
export type AdminLoginInput = z.infer<typeof adminLoginSchema>;
