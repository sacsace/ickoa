"use server";

import { auth } from "@/lib/auth";
import { editEvent, insertEvent, revalidateEvents, type EventPayload } from "@/lib/event-write";
import { prisma } from "@/lib/prisma";
import { getSiteUser } from "@/lib/session-kind";
import { canManageSiteResource, getContentActor } from "@/lib/site-permissions";

export async function createSiteEvent(data: EventPayload) {
  const siteUser = getSiteUser(await auth());
  if (!siteUser) throw new Error("Unauthorized");
  const event = await insertEvent(data, siteUser.id);
  return { id: event.id };
}

export async function updateSiteEvent(eventId: string, data: EventPayload) {
  const session = await auth();
  const siteUser = getContentActor(session);
  if (!siteUser) throw new Error("Unauthorized");

  const existing = await prisma.event.findUnique({ where: { id: eventId } });
  if (!existing) throw new Error("Not found");
  if (!canManageSiteResource(siteUser, existing.createdById)) {
    throw new Error("Forbidden");
  }

  const result = await editEvent(existing, data);
  return "error" in result ? result : { id: eventId };
}

export async function deleteSiteEvent(eventId: string) {
  const session = await auth();
  const siteUser = getContentActor(session);
  if (!siteUser) throw new Error("Unauthorized");

  const event = await prisma.event.findUnique({ where: { id: eventId } });
  if (!event) throw new Error("Not found");
  if (!canManageSiteResource(siteUser, event.createdById)) {
    throw new Error("Forbidden");
  }

  await prisma.event.delete({ where: { id: eventId } });
  revalidateEvents(eventId);
  return { ok: true as const };
}
