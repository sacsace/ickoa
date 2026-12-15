import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { AuthWriteLink } from "@/components/ui/auth-write-link";
import { EventCoverImage } from "@/components/events/event-cover-image";
import { getEvents } from "@/lib/data";
import { EventRegisterButton } from "@/components/events/event-register-button";
import { EventDeleteButton } from "@/components/events/event-delete-button";
import { OwnEntry } from "@/components/ui/own-entry";
import { createMetadata } from "@/lib/seo";
import { eventSchedule, isEventEnded } from "@/lib/event-status";
import { getEventViewer } from "@/lib/event-viewer";
import { eventDateInput, EVENT_TIME_ZONE } from "@/lib/event-time";
import { eventCoverImage, plainTextFromHtml } from "@/lib/sanitize-html";
import { ListSearch } from "@/components/ui/list-search";
import { listQuery, matchesQuery, type ListParams } from "@/lib/list-search";
import { cn } from "@/lib/utils";

export const metadata = createMetadata({
  title: "행사 일정",
  description: "첸나이 한인회 행사와 교민 모임 일정",
  path: "/events",
});

export const dynamic = "force-dynamic";

export default async function EventsPage({ searchParams }: { searchParams: Promise<ListParams & { mine?: string }> }) {
  const params = await searchParams;
  const query = listQuery(params);
  const [rows, viewer] = await Promise.all([getEvents(), getEventViewer()]);
  const { now } = viewer;
  const mine = !!viewer.actorId && params.mine === "1";
  const search = new URLSearchParams();
  if (query) search.set("q", query);
  if (!mine) search.set("mine", "1");
  const events = rows.filter((event) =>
    (!mine || viewer.actorId === event.createdById) &&
    (!query || matchesQuery(query, event.title, event.location, plainTextFromHtml(event.description),
      eventDateInput(event.date).slice(0, 10), event.date.toLocaleDateString("ko-KR", { timeZone: EVENT_TIME_ZONE }))),
  );
  const upcoming = events.filter((e) => !isEventEnded(e.date, e.registrationMode, now));
  const ended = events.filter((e) => isEventEnded(e.date, e.registrationMode, now));
  const ordered = [...upcoming, ...ended];

  return (
    <>
      <PageHeader title="행사 일정" subtitle="한인회 행사와 교민 모임 일정을 확인하세요." />
      <div className="mx-auto max-w-[1356px] px-4 py-8 md:px-6">
        <ListSearch
          query={query}
          count={ordered.length}
          placeholder="행사명, 내용, 장소, 날짜 검색"
          filters={mine ? { mine: "1" } : undefined}
          actions={<AuthWriteLink href="/events/new" label="행사 등록" />}
        >
          {viewer.actorId && (
            <Link href={search.size ? `/events?${search}` : "/events"} scroll={false}
              className={cn("mr-2 inline-flex h-9 items-center rounded-sm border border-border px-3 text-xs font-semibold",
                mine ? "bg-brand text-background" : "text-brand hover:bg-muted")}>
              {mine ? "전체 행사 보기" : "내가 등록한 행사"}
            </Link>
          )}
        </ListSearch>

        {ordered.length === 0 ? (
          <p className="border border-border bg-card py-16 text-center text-sm text-muted-foreground">
            {query ? "검색 결과가 없습니다." : "등록된 행사가 없습니다."}
          </p>
        ) : (
          <div className="grid items-start gap-4 md:grid-cols-2 lg:grid-cols-3">
            {ordered.map((event) => {
              const endedEvent = isEventEnded(event.date, event.registrationMode, now);
              const canManage = viewer.canEdit(event.createdById);
              const editHref = canManage
                ? `/events/${event.id}/edit`
                : viewer.admin ? `/admin/events/${event.id}` : null;
              const cover = eventCoverImage(event);
              return (
                <div
                  key={event.id}
                  className={cn(
                    "overflow-hidden border border-border bg-card",
                    endedEvent && "opacity-75",
                  )}
                >
                  {cover ? (
                    <div className="relative aspect-[16/9]">
                      <EventCoverImage
                        src={cover}
                        alt={event.title}
                        ended={endedEvent}
                        sizes="33vw"
                      />
                      {endedEvent ? (
                        <span className="absolute left-3 top-3 rounded bg-foreground/80 px-2 py-1 text-[11px] font-medium text-background">
                          종료
                        </span>
                      ) : null}
                    </div>
                  ) : (
                    <div className="relative flex aspect-[16/9] items-center justify-center bg-accent text-sm text-muted-foreground">
                      No Image
                      {endedEvent ? (
                        <span className="absolute left-3 top-3 rounded bg-foreground/80 px-2 py-1 text-[11px] font-medium text-background">
                          종료
                        </span>
                      ) : null}
                    </div>
                  )}
                  <div className="p-5">
                    <div className="flex items-start justify-between gap-2">
                      <Link href={`/events/${event.id}`} className="min-w-0 break-words text-[15px] font-bold hover:text-brand hover:underline">
                        <OwnEntry mine={viewer.actorId === event.createdById} />
                        {event.title}
                      </Link>
                      {editHref && (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <Link href={editHref} className="inline-flex h-8 items-center rounded-[3px] border border-border px-3 text-xs font-semibold text-brand hover:bg-muted">
                            수정
                          </Link>
                          {canManage && <EventDeleteButton eventId={event.id} title={event.title} />}
                        </div>
                      )}
                    </div>
                    <p className="mt-2 truncate text-sm text-muted-foreground">
                      {event.location}
                    </p>
                    <p className="mt-1 flex flex-wrap justify-between gap-x-2 text-sm text-muted-foreground">
                      <span>{eventDateInput(event.date).replace("T", " ").replaceAll("-", ".")}</span>
                      <span>{event._count.registrations}/{event.maxAttendees}명</span>
                    </p>
                    <div className="mt-3 h-1.5 overflow-hidden bg-muted">
                      <div
                        className={cn("h-full", endedEvent ? "bg-muted-foreground/40" : "bg-brand")}
                        style={{
                          width: `${Math.min(
                            100,
                            (event._count.registrations / Math.max(event.maxAttendees, 1)) *
                              100,
                          )}%`,
                        }}
                      />
                    </div>
                    <EventRegisterButton
                      key={viewer.memberId}
                      eventId={event.id}
                      title={event.title}
                      schedule={eventSchedule(event)}
                      count={event._count.registrations}
                      registered={viewer.registered.has(event.id)}
                      applicant={viewer.applicant}
                      initialNow={now}
                      className="mt-4 w-full"
                    />
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </>
  );
}
