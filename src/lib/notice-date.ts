const indiaDate = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export function noticeDateInput(value: Date | string) {
  const parts = Object.fromEntries(
    indiaDate.formatToParts(new Date(value)).map(({ type, value }) => [type, value]),
  );
  return `${parts.year.padStart(4, "0")}-${parts.month}-${parts.day}`;
}

export function formatNoticeDate(value: Date | string) {
  return indiaDate.format(new Date(value));
}

/** 첸나이 기준 등록일만 바꾸고 같은 날의 정렬에 쓰는 시각은 유지한다. */
export function applyNoticeDate(value: string, original = new Date()) {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) {
    throw new Error("공지사항 등록일을 확인해 주세요.");
  }
  const day = Date.parse(value);
  if (!Number.isFinite(day) || new Date(day).toISOString().slice(0, 10) !== value) {
    throw new Error("공지사항 등록일을 확인해 주세요.");
  }
  const delta = day - Date.parse(noticeDateInput(original));
  return new Date(original.getTime() + delta);
}
