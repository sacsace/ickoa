import type { Event, Prisma } from "@prisma/client";
import { revalidatePath } from "next/cache";
import { parseSchedule, type ScheduleInput } from "@/lib/event-status";
import { resolveMapsUrlCoords } from "@/lib/google-maps-url";
import { revalidateHome } from "@/lib/home-cache";
import { prisma } from "@/lib/prisma";
import { firstImageSrcFromHtml, plainTextFromHtml, sanitizePostHtml } from "@/lib/sanitize-html";

export type EventPayload = ScheduleInput & {
  title: string;
  description: string;
  location: string;
  image?: string;
  mapsUrl?: string;
};

export function revalidateEvents(id: string) {
  revalidateHome();
  revalidatePath("/events");
  revalidatePath(`/events/${id}`);
  revalidatePath(`/events/${id}/edit`);
  revalidatePath("/admin/events");
  revalidatePath(`/admin/events/${id}`);
}

// Both edits and signups lock the same event before reading the current headcount.
export async function lockEvent(tx: Prisma.TransactionClient, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "Event" WHERE "id" = ${id} FOR UPDATE`;
}

async function prepareEvent(input: EventPayload, existing?: Event) {
  const title = input.title.trim();
  const description = sanitizePostHtml(input.description.trim());
  const location = input.location.trim();
  if (!title || !plainTextFromHtml(description) || !location) {
    throw new Error("제목, 내용, 장소를 입력해 주세요.");
  }
  const schedule = parseSchedule(input, existing);
  const value = input.mapsUrl?.trim();
  const mapsUrl = !value ? null : /^https?:\/\//i.test(value) ? value : `https://${value}`;
  const coords = mapsUrl ? await resolveMapsUrlCoords(mapsUrl) : null;
  const image = input.image === undefined ? existing?.image : input.image.trim();
  return {
    title, description, location, mapsUrl, ...schedule,
    image: image || firstImageSrcFromHtml(description) || null,
    lat: coords?.lat ?? null,
    lng: coords?.lng ?? null,
  };
}

export async function insertEvent(input: EventPayload, createdById: string) {
  const data = await prepareEvent(input);
  const event = await prisma.event.create({ data: { ...data, createdById } });
  revalidateEvents(event.id);
  return event;
}

export async function editEvent(existing: Event, input: EventPayload) {
  const { id } = existing;
  const data = await prepareEvent(input, existing);
  const result = await prisma.$transaction(async (tx) => {
    await lockEvent(tx, id);
    const count = await tx.eventRegistration.count({ where: { eventId: id } });
    if (count > data.maxAttendees) {
      return { error: `현재 ${count}명이 신청했습니다. 정원을 ${count}명 이상으로 설정해 주세요.` };
    }
    return tx.event.update({ where: { id }, data });
  });
  if (!("error" in result)) revalidateEvents(id);
  return result;
}
