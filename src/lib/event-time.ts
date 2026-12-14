export const EVENT_TIME_ZONE = "Asia/Kolkata";

const inputFormat = new Intl.DateTimeFormat("en-GB", {
  timeZone: EVENT_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** datetime-local 입력값은 브라우저와 서버의 시간대에 관계없이 첸나이 시각이다. */
export function eventDateInput(value: Date | string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const parts = Object.fromEntries(inputFormat.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}`;
}

export function parseEventDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) {
    throw new Error("행사 일시를 확인해 주세요.");
  }
  // 인도 표준시는 연중 UTC+05:30이다. 2월 30일처럼 자동 보정되는 날짜도 거부한다.
  const date = new Date(`${value}:00+05:30`);
  if (eventDateInput(date) !== value) throw new Error("행사 일시를 확인해 주세요.");
  return date;
}
