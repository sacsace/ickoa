"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminBackLink } from "@/components/admin/admin-board-ui";
import { Button } from "@/components/ui/button";
import { ContentEditor } from "@/components/community/content-editor";
import { createEvent, updateEvent } from "@/actions/admin";
import { EventScheduleFields, readSchedule, type ScheduleInitial } from "@/components/events/event-schedule-fields";
import { plainTextFromHtml } from "@/lib/sanitize-html";

type EventsFormProps = {
  initial?: ScheduleInitial & {
    id: string;
    title: string;
    description: string;
    location: string;
    mapsUrl?: string | null;
  };
};

export function AdminEventsForm({ initial }: EventsFormProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: initial?.title ?? "",
    description: initial?.description ?? "",
    location: initial?.location ?? "",
    mapsUrl: initial?.mapsUrl ?? "",
  });

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const element = e.currentTarget;
    setError(null);
    if (!form.title.trim() || !plainTextFromHtml(form.description) || !form.location.trim()) {
      setError("제목, 설명, 장소를 입력해 주세요.");
      return;
    }
    startTransition(async () => {
      try {
        const payload = {
          title: form.title,
          description: form.description,
          location: form.location,
          mapsUrl: form.mapsUrl || undefined,
          ...readSchedule(element),
        };
        if (initial) {
          const result = await updateEvent(initial.id, payload);
          if ("error" in result) return setError(result.error);
          router.push("/admin/events");
        } else {
          const event = await createEvent(payload);
          router.push(`/admin/events/${event.id}`);
        }
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "저장에 실패했습니다.");
      }
    });
  }

  return (
    <>
      <AdminPageHeader
        title={initial ? "이벤트 수정" : "이벤트 등록"}
        subtitle={initial ? "행사 정보를 수정합니다" : "새 행사를 등록합니다"}
      />
      <AdminBackLink href="/admin/events" />

      <form onSubmit={handleSubmit} className="space-y-4 border border-border p-4">
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">제목 *</label>
          <input
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            className="h-11 w-full border border-border bg-background px-4 text-sm"
            required
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">설명 *</label>
          <ContentEditor
            value={form.description}
            onChange={(description) => setForm({ ...form, description })}
            placeholder="행사 내용을 입력하세요"
            minHeight={240}
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">장소 *</label>
          <input
            value={form.location}
            onChange={(e) => setForm({ ...form, location: e.target.value })}
            className="h-11 w-full border border-border bg-background px-4 text-sm"
            required
          />
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">
            Google 지도 URL
          </label>
          <input
            value={form.mapsUrl}
            onChange={(e) => setForm({ ...form, mapsUrl: e.target.value })}
            placeholder="https://maps.google.com/... 또는 https://maps.app.goo.gl/..."
            className="h-11 w-full border border-border bg-background px-4 text-sm"
          />
        </div>
        <EventScheduleFields initial={initial} />
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={isPending}>
            {isPending ? "저장 중..." : initial ? "수정" : "등록"}
          </Button>
          <Link href="/admin/events">
            <Button type="button" size="sm" variant="outline">
              취소
            </Button>
          </Link>
        </div>
      </form>
    </>
  );
}
