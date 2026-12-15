"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { deleteSiteEvent } from "@/actions/events";
import { deleteClubIntro, deleteOwnPost, moderateComment } from "@/actions/community";
import { deleteOwnedBusiness } from "@/actions/business";
import { deleteSiteGuide } from "@/actions/guides";
import { deleteGalleryAlbum, deleteMagazineIssue, deleteNews } from "@/actions/admin";
import { AdminConfirmDialog } from "@/components/admin/admin-confirm-dialog";
import { ListSearchInput } from "@/components/ui/list-search";
import { Button } from "@/components/ui/button";
import { matchesQuery } from "@/lib/list-search";
import { eventDateInput } from "@/lib/event-time";
import type { ContentKind, getMyContent, MyEntry } from "@/lib/my-content";

const removeEntry = {
  행사: deleteSiteEvent, 게시글: deleteOwnPost, 동호회: deleteClubIntro,
  댓글: (id) => moderateComment(id, { remove: true }),
  기업: deleteOwnedBusiness, "생활 가이드": deleteSiteGuide, 뉴스: deleteNews,
  공지사항: deleteNews, 갤러리: deleteGalleryAlbum, 한인회보: deleteMagazineIssue,
} satisfies Record<ContentKind, (id: string) => Promise<unknown>>;

const warnings: Partial<Record<ContentKind, string>> = {
  행사: "참가 신청 기록도 함께 삭제됩니다.",
  게시글: "댓글과 답글도 함께 삭제됩니다.",
  댓글: "이 댓글에 달린 답글은 남습니다.",
  동호회: "동호회와 회원 가입 기록도 함께 삭제됩니다.",
  갤러리: "앨범에 등록한 사진과 동영상도 목록에서 사라집니다.",
};

const selectClass = "h-10 min-w-0 rounded-[3px] border border-border bg-card px-3 text-sm";

export function MyContent({ entries, destinations, registrations }: NonNullable<Awaited<ReturnType<typeof getMyContent>>>) {
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState("");
  const [destination, setDestination] = useState("");
  const [target, setTarget] = useState<MyEntry | null>(null);
  const [error, setError] = useState("");
  const [busy, startTransition] = useTransition();
  const kinds = [...new Set(entries.map((item) => item.kind))];
  const rows = entries.filter((item) => (!filter || item.kind === filter) && matchesQuery(query, item.title, item.kind));

  function remove(item: MyEntry) {
    startTransition(async () => {
      try {
        await removeEntry[item.kind](item.id);
        if (filter && entries.filter((e) => e.kind === filter).length === 1) setFilter("");
        router.refresh();
      } catch {
        setError("삭제하지 못했습니다. 로그인 상태와 권한을 확인해 주세요.");
      } finally {
        setTarget(null);
      }
    });
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-bold">내가 등록한 항목 <span className="ml-1 text-brand">{entries.length}</span></h2>
        <div className="flex w-full gap-2 sm:w-auto">
          <select aria-label="등록할 메뉴" className={`${selectClass} flex-1 sm:w-60`} value={destination} onChange={(e) => setDestination(e.target.value)}>
            <option value="">등록할 메뉴 선택</option>
            {destinations.map(({ label, href }) => <option key={href} value={href}>{label}</option>)}
          </select>
          <Button type="button" className="h-10 shrink-0" disabled={!destination} onClick={() => router.push(destination)}>새로 등록</Button>
        </div>
      </div>
      <div className="mb-3 flex items-center gap-2">
        <select className={selectClass} aria-label="종류별 보기" value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="">전체</option>
          {kinds.map((kind) => <option key={kind}>{kind}</option>)}
        </select>
        <div className="min-w-0 flex-1">
          <ListSearchInput query={query} onQueryChange={setQuery} placeholder="제목, 이름, 종류 검색" />
        </div>
      </div>
      {error && <p className="mb-3 text-red-600" role="alert">{error}</p>}
      <ul className="divide-y divide-border border-y border-border bg-card">
        {rows.map((row) => (
          <li key={`${row.kind}-${row.id}`} className="flex flex-wrap items-center gap-2 px-2 py-4 sm:gap-4">
            <span className="w-20 text-xs font-medium text-brand">{row.kind}</span>
            <Link href={row.href} className="order-first w-full break-words font-medium hover:underline sm:order-none sm:min-w-0 sm:flex-1">{row.title}</Link>
            <time className="mr-auto text-xs text-muted-foreground">{eventDateInput(row.createdAt).slice(0, 10)}</time>
            <div className="flex items-center gap-3 text-sm">
              <Link className="py-2 text-brand hover:underline" href={row.editHref}>수정</Link>
              <button className="py-2 text-red-600 hover:underline [.dark_&]:text-red-400" type="button" disabled={busy}
                onClick={() => { setTarget(row); setError(""); }}>삭제</button>
            </div>
          </li>
        ))}
        {!rows.length && <li className="py-12 text-center text-muted-foreground">
          {entries.length ? "검색 결과가 없습니다." : "아직 등록한 항목이 없습니다."}
        </li>}
      </ul>
      <h2 className="mb-3 mt-10 text-lg font-bold">내가 신청한 행사 <span className="ml-1 text-brand">{registrations.length}</span></h2>
      <ul className="divide-y divide-border border-y border-border bg-card">
        {registrations.map((event) => (
          <li key={event.id}>
            <Link href={`/events/${event.id}`} className="flex flex-wrap items-center gap-3 px-2 py-4 hover:bg-muted">
              <span className="min-w-0 flex-1 break-words font-medium">{event.title}</span>
              <span className="text-xs text-muted-foreground">{eventDateInput(event.date).slice(0, 10)}</span>
              <span className="text-sm text-brand">신청 내역 보기</span>
            </Link>
          </li>
        ))}
        {!registrations.length && <li className="py-8 text-center text-muted-foreground">아직 신청한 행사가 없습니다.</li>}
      </ul>
      <AdminConfirmDialog
        open={target !== null} title={`${target?.kind ?? ""} 삭제`}
        description={target ? `「${target.title}」을 삭제할까요? ${warnings[target.kind] ?? "삭제 후에는 복구할 수 없습니다."}` : ""}
        destructive confirmLabel="삭제" loading={busy}
        onConfirm={() => { if (target) remove(target); }} onCancel={() => setTarget(null)}
      />
    </>
  );
}
