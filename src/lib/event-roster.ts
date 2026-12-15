import { auth } from "@/lib/auth";
import { eventDateInput } from "@/lib/event-time";
import { savedGolfAnswers } from "@/lib/golf-answers";
import { usesGolfForm } from "@/lib/golf-registration";
import { prisma } from "@/lib/prisma";
import { getAdminUser, getSiteUser } from "@/lib/session-kind";

// Event editing privileges never grant access to personal registration details.
export async function eventAccountId() {
  const session = await auth();
  return (getSiteUser(session) ?? getAdminUser(session))?.id;
}

export async function getOwnedEventRoster(eventId: string) {
  const createdById = await eventAccountId();
  if (!createdById) return null;
  const event = await prisma.event.findUnique({
    where: { id: eventId, createdById },
    select: {
      title: true, date: true, maxAttendees: true, registrationForm: true,
      registrations: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        select: {
          id: true, checkedIn: true, createdAt: true, name: true, phone: true, email: true, golfAnswers: true,
          user: { select: { name: true, email: true, phone: true } },
        },
      },
    },
  });
  if (!event) return null;
  const { registrations, ...details } = event;
  return {
    ...details,
    hasGolf: usesGolfForm(event.title, event.registrationForm) || registrations.some((item) => item.golfAnswers !== null),
    attendees: registrations.map(({ id, checkedIn, createdAt, name, phone, email, user, golfAnswers }) => ({
      id, checkedIn,
      golf: golfAnswers ? savedGolfAnswers.safeParse(golfAnswers).data ?? null : null,
      date: eventDateInput(createdAt).replace("T", " "),
      // Legacy registrations lack a submitted name. Never fill a deliberately blank email.
      name: name ?? (user.name?.trim() || "이름 없음"),
      phone: name === null ? user.phone : phone,
      email: name === null ? user.email : email,
    })),
  };
}
