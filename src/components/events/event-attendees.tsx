"use client";

import { useState } from "react";
import { ListSearchInput } from "@/components/ui/list-search";
import { matchesQuery } from "@/lib/list-search";

type Attendee = {
  id: string;
  checkedIn: boolean;
  date: string;
  name: string;
  contact: string | null;
  contactType: "tel" | "mailto";
};

export function EventAttendees({
  attendees,
  maxAttendees,
}: {
  attendees: Attendee[];
  maxAttendees: number;
}) {
  const checkedInCount = attendees.filter((a) => a.checkedIn).length;
  const [query, setQuery] = useState("");
  const filtered = attendees.filter((item) =>
    matchesQuery(query, item.name, item.contact, item.date, item.checkedIn ? "체크인" : "신청"),
  );

  return (
    <section className="mt-8 border border-border bg-card">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-border px-4 py-4 md:px-5">
        <div>
          <h2 className="text-base font-semibold tracking-tight text-foreground">
            참가 신청자
          </h2>
          <p className="mt-1 text-sm text-muted-foreground">
            등록자만 볼 수 있는 목록입니다.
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

      <div className="ml-auto max-w-md px-4 py-3 md:px-5">
        <ListSearchInput query={query} onQueryChange={setQuery} placeholder="이름, 연락처, 신청일, 상태 검색" />
      </div>
      {filtered.length === 0 ? (
        <p className="px-4 py-12 text-center text-sm text-muted-foreground md:px-5">
          {query.trim() ? "검색 결과가 없습니다." : "아직 참가 신청한 사람이 없습니다."}
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] border-collapse text-[13px] leading-snug">
            <thead>
              <tr className="border-b border-border bg-muted/40 text-muted-foreground">
                <th className="w-12 px-3 py-2.5 text-center font-medium">번호</th>
                <th className="px-3 py-2.5 text-left font-medium">이름</th>
                <th className="px-3 py-2.5 text-left font-medium">연락처</th>
                <th className="w-28 px-3 py-2.5 text-center font-medium">신청일</th>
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
                      {item.contact ? (
                        <a
                          href={`${item.contactType}:${item.contact}`}
                          className="hover:text-foreground hover:underline"
                        >
                          {item.contact}
                        </a>
                      ) : "—"}
                    </td>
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
