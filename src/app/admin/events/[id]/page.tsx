import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { AdminEventsForm } from "@/components/admin/admin-events-form";
import { EventRoster } from "@/components/events/event-roster";
import { eventSchedule } from "@/lib/event-status";

export const dynamic = "force-dynamic";

export default async function AdminEventEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const event = await prisma.event.findUnique({
    where: { id },
    include: { _count: { select: { registrations: true } } },
  });
  if (!event) notFound();

  return (
    <>
      <AdminEventsForm
        initial={{
          id: event.id,
          title: event.title,
          description: event.description,
          location: event.location,
          mapsUrl: event.mapsUrl,
          ...eventSchedule(event),
          registrationCount: event._count.registrations,
        }}
      />
      <EventRoster event={event} />
    </>
  );
}
