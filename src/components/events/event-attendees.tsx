"use client";

import { useState } from "react";
import { Download, ScanLine } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EventCheckin } from "@/components/events/event-checkin";
import { ListSearchInput } from "@/components/ui/list-search";
import { matchesQuery } from "@/lib/list-search";
import type { getOwnedEventRoster } from "@/lib/event-roster";

type Roster = NonNullable<Awaited<ReturnType<typeof getOwnedEventRoster>>>;

export function EventAttendees({
  eventId,
  hasGolf,
  attendees,
  maxAttendees,
}: Pick<Roster, "hasGolf" | "attendees" | "maxAttendees"> & { eventId: string }) {
  const checkedInCount = attendees.filter((a) => a.checkedIn).length;
  const [query, setQuery] = useState("");
  const [checking, setChecking] = useState(false);
  const filtered = attendees.filter((item) =>
    matchesQuery(query, item.name, item.phone, item.email, item.date, item.checkedIn ? "체크인" : "신청",
      item.golf?.kakaoId, item.golf?.gender, item.golf?.preferredSlots.join(" ")),
  );

  return (
    <section className="mt-8 border border-border bg-card">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border px-4 py-4 md:px-5">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-foreground">
            참가 신청자
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            행사 작성자만 신청자 명단을 확인하고 다운로드할 수 있습니다.
          </p>
        </div>
        <p className="text-sm text-muted-foreground">
          <span className="font-medium text-foreground">{attendees.length}</span>
          {" / "}
          {maxAttendees}명
          {attendees.length > 0 ? (
            <span className="ml-2 text-xs">
              · 체크인 {checkedInCount}명
            </span>
          ) : null}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 md:px-5">
        <div className="flex flex-wrap gap-2">
          <Button type="button" aria-expanded={checking} onClick={() => setChecking(!checking)}>
            <ScanLine className="size-4" />{checking ? "체크인 닫기" : "QR 체크인"}
          </Button>
          <a href={`/api/events/${eventId}/attendees`} download
            className="inline-flex h-9 items-center gap-1.5 rounded-[3px] border border-border px-3 text-sm font-semibold hover:bg-muted">
            <Download className="size-4" />전체 명단 다운로드 (엑셀)
          </a>
        </div>
        <div className="w-full md:max-w-md md:flex-1">
          <ListSearchInput query={query} onQueryChange={setQuery}
            placeholder={hasGolf ? "이름, 연락처, 카카오톡 ID, 희망 시간 검색" : "이름, 연락처, 이메일, 신청일, 상태 검색"} />
        </div>
      </div>
      {checking && <div className="border-t border-border bg-muted/40 px-4 py-4 md:px-5"><EventCheckin eventId={eventId} /></div>}
      {filtered.length === 0 ? (
        <p className="px-4 py-12 text-center text-sm text-muted-foreground md:px-5">
          {query.trim() ? "검색 결과가 없습니다." : "아직 참가 신청한 사람이 없습니다."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className={`w-full border-collapse text-[13px] leading-snug ${hasGolf ? "min-w-[1080px]" : "min-w-[620px]"}`}>
            <thead>
              <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                <th className="w-12 px-3 py-2.5 text-center font-medium">번호</th>
                <th className="px-3 py-2.5 text-left font-medium">이름</th>
                <th className="px-3 py-2.5 text-left font-medium">연락처</th>
                {hasGolf && <>
                  <th className="px-3 py-2.5 text-left font-medium">성별 · 카카오톡 ID</th>
                  <th className="px-3 py-2.5 text-left font-medium">희망 슬롯</th>
                  <th className="px-3 py-2.5 text-left font-medium">TNGF 회원 · 참가비</th>
                  <th className="px-3 py-2.5 text-left font-medium">안내 및 동의</th>
                </>}
                <th className="w-44 px-3 py-2.5 text-center font-medium">신청 일시 (인도 시간)</th>
                <th className="w-20 px-3 py-2.5 text-center font-medium">상태</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((item, index) => {
                return (
                  <tr
                    key={item.id}
                    className="border-b border-border last:border-b-0 hover:bg-muted/30"
                  >
                    <td className="px-3 py-3 text-center text-muted-foreground">
                      {filtered.length - index}
                    </td>
                    <td className="px-3 py-3 font-medium text-foreground">
                      {item.name}
                    </td>
                    <td className="px-3 py-3 text-muted-foreground">
                      {item.phone && <a href={`tel:${item.phone}`} className="block hover:underline">{item.phone}</a>}
                      {item.email && <a href={`mailto:${item.email}`} className="block hover:underline">{item.email}</a>}
                      {!item.phone && !item.email && "—"}
                    </td>
                    {hasGolf && (item.golf ? <>
                      <td className="max-w-44 break-words px-3 py-3">{item.golf.gender}<br />{item.golf.kakaoId}</td>
                      <td className="whitespace-nowrap px-3 py-3">{item.golf.preferredSlots.map((slot) => <div key={slot}>{slot}</div>)}</td>
                      <td className="whitespace-nowrap px-3 py-3">{item.golf.tngfMember === "예" ? "회원" : "비회원"}<br />INR {item.golf.feeInr.toLocaleString("en-IN")}</td>
                      <td className="whitespace-nowrap px-3 py-3">참가비 확인<br />개인정보 동의</td>
                    </> : <td colSpan={4} className="px-3 py-3 text-muted-foreground">골프대회 응답 없음</td>)}
                    <td className="whitespace-nowrap px-3 py-3 text-center text-muted-foreground">
                      {item.date}
                    </td>
                    <td className="px-3 py-3 text-center">
                      {item.checkedIn ? (
                        <span className="inline-block rounded bg-brand/10 px-2 py-0.5 text-[11px] font-medium text-brand">
                          체크인
                        </span>
                      ) : (
                        <span className="inline-block rounded bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                          신청
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
