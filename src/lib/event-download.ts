import { eventDateInput } from "@/lib/event-time";

export function eventFileName(title: string, date: Date, suffix: "QR.png" | "참가신청자.xlsx") {
  const name = title.slice(0, 50).replace(/[^\p{L}\p{M}\p{N}()_-]+/gu, " ").trim() || "행사";
  return `${eventDateInput(date).slice(0, 10)}_${name}_${suffix}`;
}
