import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAdminUser, getSiteUser } from "@/lib/session-kind";
import { canManageSiteResource, getContentActor } from "@/lib/site-permissions";

export async function getEventViewer(eventId?: string) {
  const session = await auth();
  const member = getSiteUser(session);
  const actor = getContentActor(session);
  const admin = (member ?? getAdminUser(session))?.role === "EVENT_ADMIN";
  const profile = member ? await prisma.user.findUnique({
    where: { id: member.id },
    select: {
      name: true, phone: true, email: true,
      eventRegs: { where: { eventId }, select: { eventId: true } },
    },
  }) : null;
  const registered = new Set(profile?.eventRegs.map((reg) => reg.eventId));
  return {
    now: Date.now(),
    memberId: member?.id,
    actorId: actor?.id,
    applicant: profile ? { name: profile.name, phone: profile.phone, email: profile.email } : null,
    registered,
    canEdit: (owner: string | null) => canManageSiteResource(actor, owner),
    admin,
  };
}
