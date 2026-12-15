import { notFound, redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { EventForm } from "@/components/events/event-form";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canManageSiteResource, getContentActor } from "@/lib/site-permissions";
import { createMetadata } from "@/lib/seo";
import { eventSchedule } from "@/lib/event-status";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const event = await prisma.event.findUnique({
    where: { id },
    select: { title: true },
  });
  return createMetadata({
    title: event ? `${event.title} 수정` : "행사 수정",
    path: `/events/${id}/edit`,
    noIndex: true,
  });
}

export default async function EditEventPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const session = await auth();
  const siteUser = getContentActor(session);
  if (!siteUser) {
    redirect(`/login?callbackUrl=${encodeURIComponent(`/events/${id}/edit`)}`);
  }

  const event = await prisma.event.findUnique({
    where: { id },
    include: { _count: { select: { registrations: true } } },
  });
  if (!event) notFound();
  if (!canManageSiteResource(siteUser, event.createdById)) {
    redirect(`/events/${id}`);
  }

  return (
    <>
      <PageHeader
        title="행사 수정"
        subtitle={event.title}
        backHref={`/events/${event.id}`}
      />
      <div className="mx-auto max-w-[1356px] px-4 py-8 md:px-6">
        <EventForm
          mode="edit"
          initial={{
            id: event.id,
            title: event.title,
            description: event.description,
            location: event.location,
            mapsUrl: event.mapsUrl,
            ...eventSchedule(event),
            registrationCount: event._count.registrations,
            image: event.image,
          }}
        />
      </div>
    </>
  );
}
