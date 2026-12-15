import { EventAttendees } from "@/components/events/event-attendees";
import { getOwnedEventRoster } from "@/lib/event-roster";

export async function EventRoster({ event }: { event: { id: string } }) {
  const roster = await getOwnedEventRoster(event.id);
  if (!roster) return null;
  return (
    <EventAttendees
      eventId={event.id}
      hasGolf={roster.hasGolf}
      attendees={roster.attendees}
      maxAttendees={roster.maxAttendees}
    />
  );
}
