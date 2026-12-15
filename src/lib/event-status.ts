import type { EventRegistrationForm, EventRegistrationMode } from "@prisma/client";
import { parseEventDate } from "@/lib/event-time";

export type EventSchedule = {
  date: Date;
  maxAttendees: number;
  registrationOpensAt: Date | null;
  registrationClosesAt: Date | null;
  registrationMode: EventRegistrationMode;
  registrationForm: EventRegistrationForm;
};

export type ScheduleInput = {
  date: string;
  maxAttendees: number;
  registrationOpensAt?: string;
  registrationClosesAt?: string;
  registrationMode?: EventRegistrationMode;
  registrationForm?: EventRegistrationForm;
};

export function parseSchedule(input: ScheduleInput, previous?: EventSchedule): EventSchedule {
  const date = parseEventDate(input.date);
  const { maxAttendees } = input;
  if (!Number.isInteger(maxAttendees) || maxAttendees < 1 || maxAttendees > 2147483647) {
    throw new Error("참가 정원은 1명 이상의 정수로 입력해 주세요.");
  }
  const registrationMode = input.registrationMode ?? previous?.registrationMode ?? "AUTO";
  if (!["AUTO", "CLOSED", "ENDED"].includes(registrationMode)) {
    throw new Error("접수 상태를 확인해 주세요.");
  }
  const registrationForm = input.registrationForm ?? previous?.registrationForm ?? "AUTO";
  if (!["AUTO", "STANDARD", "GOLF"].includes(registrationForm)) {
    throw new Error("참가 신청 양식을 확인해 주세요.");
  }
  function parseBoundary(value: string | undefined, fallback?: Date | null) {
    if (value === undefined) return fallback ?? null;
    if (value === "") return null;
    try {
      return parseEventDate(value);
    } catch {
      throw new Error("접수 시작과 마감 일시를 확인해 주세요.");
    }
  }
  const registrationOpensAt = parseBoundary(input.registrationOpensAt, previous?.registrationOpensAt);
  const registrationClosesAt = parseBoundary(input.registrationClosesAt, previous?.registrationClosesAt);
  if (registrationClosesAt && registrationClosesAt > date) {
    throw new Error("접수 마감은 행사 일시를 넘길 수 없습니다.");
  }
  if (registrationOpensAt && registrationOpensAt >= (registrationClosesAt ?? date)) {
    throw new Error("접수 시작은 마감과 행사 일시보다 빨라야 합니다.");
  }
  return { date, maxAttendees, registrationOpensAt, registrationClosesAt, registrationMode, registrationForm };
}

export function isEventEnded(date: Date | string, mode?: EventRegistrationMode, now = Date.now()) {
  return mode === "ENDED" || new Date(date).getTime() <= now;
}

export const registrationLabels = {
  ended: "행사 종료",
  closed: "접수 마감",
  upcoming: "접수 예정",
  full: "정원 마감",
  open: "접수 중",
};

export function registrationStatus(event: EventSchedule, count: number, now = Date.now()) {
  if (isEventEnded(event.date, event.registrationMode, now)) return "ended";
  if (event.registrationMode === "CLOSED" || (event.registrationClosesAt && now >= event.registrationClosesAt.getTime())) return "closed";
  if (event.registrationOpensAt && now < event.registrationOpensAt.getTime()) return "upcoming";
  if (count >= event.maxAttendees) return "full";
  return "open";
}

/** Only pass the public schedule to interactive components. */
export function eventSchedule({ date, maxAttendees, registrationOpensAt, registrationClosesAt, registrationMode, registrationForm }: EventSchedule) {
  return { date, maxAttendees, registrationOpensAt, registrationClosesAt, registrationMode, registrationForm };
}
