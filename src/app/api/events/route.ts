import { Prisma } from "@prisma/client";
import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSiteUser } from "@/lib/session-kind";
import { isEventEnded } from "@/lib/event-status";
import QRCode from "qrcode";
import { randomUUID } from "crypto";

export async function GET() {
  const events = await prisma.event.findMany({
    include: { _count: { select: { registrations: true } } },
    orderBy: { date: "asc" },
  });
  return NextResponse.json(events);
}

export async function POST(request: Request) {
  const session = await auth();
  const userId = getSiteUser(session)?.id;
  if (!userId) {
    return NextResponse.json({ error: "로그인해 주세요." }, { status: 401 });
  }

  const payload = await request.json().catch(() => null);
  const eventId = payload?.eventId;
  if (typeof eventId !== "string" || !eventId.trim()) {
    return NextResponse.json({ error: "행사를 선택해 주세요." }, { status: 400 });
  }

  for (let attempt = 0; attempt < 5; attempt++) {
    try {
      const result = await prisma.$transaction(async (tx) => {
        const existing = await tx.eventRegistration.findUnique({
          where: { eventId_userId: { eventId, userId } },
        });
        if (existing) return { registration: existing, status: 200 };

        const event = await tx.event.findUnique({
          where: { id: eventId },
          select: { date: true, maxAttendees: true, _count: { select: { registrations: true } } },
        });
        if (!event) return { error: "행사를 찾을 수 없습니다.", status: 404 };
        if (isEventEnded(event.date)) return { error: "종료된 행사입니다.", status: 400 };
        if (event._count.registrations >= event.maxAttendees) {
          return { error: "신청 정원이 찼습니다.", status: 400 };
        }

        const registration = await tx.eventRegistration.create({
          data: { eventId, userId, qrCode: randomUUID() },
        });
        return { registration, status: 201 };
      }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable });

      if (!result.registration) {
        return NextResponse.json({ error: result.error }, { status: result.status });
      }
      const qrDataUrl = await QRCode.toDataURL(result.registration.qrCode);
      return NextResponse.json({ ...result.registration, qrDataUrl }, { status: result.status });
    } catch (error) {
      if (!(error instanceof Prisma.PrismaClientKnownRequestError) ||
          !["P2034", "P2002"].includes(error.code)) throw error;
    }
  }

  return NextResponse.json({ error: "신청이 몰리고 있습니다. 잠시 후 다시 시도해 주세요." }, { status: 503 });
}
