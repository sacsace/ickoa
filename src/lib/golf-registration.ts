import type { EventRegistrationForm } from "@prisma/client";

export const golfSlots = ["오전 06:30", "오후 12:30"] as const;
export const golfFees = { member: 6500, standard: 8000 } as const;

export function usesGolfForm(title: string, form: EventRegistrationForm) {
  return form === "GOLF" || (form === "AUTO" && /골프\s*대회|\bgolf\s+(?:tournament|championship)\b/i.test(title));
}
