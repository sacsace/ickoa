import { z } from "zod";
import { golfFees, golfSlots } from "@/lib/golf-registration";

export const golfAnswers = z.object({
  gender: z.enum(["남성", "여성"], { error: "성별을 선택해 주세요." }),
  kakaoId: z.string({ error: "카카오톡 아이디를 입력해 주세요." }).trim()
    .min(1, "카카오톡 아이디를 입력해 주세요.").max(80, "카카오톡 아이디는 80자 이내로 입력해 주세요."),
  preferredSlots: z.array(z.enum(golfSlots), { error: "참석 희망 슬롯을 선택해 주세요." })
    .min(1, "참석 희망 슬롯을 선택해 주세요.").max(golfSlots.length)
    .refine((slots) => new Set(slots).size === slots.length, "같은 슬롯은 한 번만 선택해 주세요."),
  feeConfirmed: z.literal("예", { error: "현장 참가비 안내를 확인해 주세요." }),
  tngfMember: z.enum(["예", "아니요"], { error: "코스모 TNGF 회원 여부를 선택해 주세요." }),
  consent: z.literal("예", { error: "대회 신청 및 개인정보 제공에 동의해 주세요." }),
});

export const savedGolfAnswers = golfAnswers.extend({ feeInr: z.number().int().positive() });

export function withGolfFee(answers: z.infer<typeof golfAnswers>) {
  return { ...answers, feeInr: answers.tngfMember === "예" ? golfFees.member : golfFees.standard };
}
