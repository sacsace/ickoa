import writeXlsxFile, { type Row } from "write-excel-file/universal-single-thread";
import { eventFileName } from "@/lib/event-download";
import { getOwnedEventRoster } from "@/lib/event-roster";

export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const roster = await getOwnedEventRoster(id);
  const headers = { "Cache-Control": "private, no-store" };
  if (!roster) {
    return Response.json({ error: "행사 작성자만 명단을 다운로드할 수 있습니다." }, { status: 403, headers });
  }

  const golfLabels = ["성별", "카카오톡 아이디", "참석 희망 슬롯", "코스모 TNGF 회원", "참가비 (INR)", "현장 현금 결제 안내 확인", "대회 신청 및 개인정보 제공 동의"];
  const heading: Row = ["번호", "이름", "연락처", "이메일", "신청 일시 (인도 시간)", "상태",
    ...(roster.hasGolf ? golfLabels : []),
  ].map((value) => ({
    value, fontWeight: "bold", textColor: "#FFFFFF", backgroundColor: "#2A4560", height: 24, alignVertical: "center",
  }));
  // Explicit text cells preserve international prefixes, leading zeroes and formula-like names.
  const rows = roster.attendees.map((person, index): Row => [
    roster.attendees.length - index,
    { type: String, value: person.name },
    { type: String, value: person.phone ?? "" },
    { type: String, value: person.email ?? "" },
    person.date,
    person.checkedIn ? "체크인" : "신청",
    ...(roster.hasGolf ? [
      person.golf?.gender, person.golf?.kakaoId, person.golf?.preferredSlots.join(" / "),
      person.golf?.tngfMember, person.golf?.feeInr, person.golf?.feeConfirmed, person.golf?.consent,
    ] : []),
  ]);
  const workbook = await writeXlsxFile([heading, ...rows], {
    sheet: "참가 신청자",
    columns: [10, 24, 28, 40, 28, 14, ...(roster.hasGolf ? [12, 25, 32, 24, 18, 34, 40] : [])].map((width) => ({ width })),
    stickyRowsCount: 1,
    autoFilter: { from: { row: 1, column: 1 }, to: { row: rows.length + 1, column: heading.length } },
  }).toArrayBuffer();
  const filename = encodeURIComponent(eventFileName(roster.title, roster.date, "참가신청자.xlsx"));
  return new Response(workbook, {
    headers: {
      ...headers,
      "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="attendees.xlsx"; filename*=UTF-8''${filename}`,
    },
  });
}
