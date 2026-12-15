import { z } from "zod";
import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSiteUser } from "@/lib/session-kind";
import { registrationStatus } from "@/lib/event-status";
import { lockEvent } from "@/lib/event-write";
import { usesGolfForm } from "@/lib/golf-registration";
import { golfAnswers, withGolfFee } from "@/lib/golf-answers";
import QRCode from "qrcode";
import { randomUUID } from "crypto";

const application = z.object({
  name: z.string().trim().min(1).max(80),
  phone: z.string().trim().max(32).regex(/^\+?[0-9 ().-]+$/)
    .refine((phone) => /^\d{7,15}$/.test(phone.replace(/\D/g, ""))),
  email: z.string().trim().max(254).pipe(z.union([z.email(), z.literal("")])).optional(),
});

const unavailable = {
  ended: "종료된 행사입니다.",
  upcoming: "아직 접수 시작 전입니다.",
  closed: "참가 신청이 마감되었습니다.",
  full: "신청 정원이 찼습니다.",
};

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

  const info = application.safeParse(payload);
  const result = await prisma.$transaction(async (tx) => {
    await lockEvent(tx, eventId);
    const existing = await tx.eventRegistration.findUnique({
      where: { eventId_userId: { eventId, userId } },
      select: { qrCode: true },
    });
    // A returning member can reopen the same QR even after signups close.
    if (existing) return { qrCode: existing.qrCode, status: 200 };

    const event = await tx.event.findUnique({
      where: { id: eventId },
      select: {
        title: true, registrationForm: true, date: true, maxAttendees: true, registrationMode: true,
        registrationOpensAt: true, registrationClosesAt: true,
        _count: { select: { registrations: true } },
      },
    });
    if (!event) return { error: "행사를 찾을 수 없습니다.", status: 404 };
    const state = registrationStatus(event, event._count.registrations);
    if (state !== "open") return { error: unavailable[state], status: 409 };
    if (!info.success) {
      const field = info.error.issues[0].path[0];
      const error = field === "phone" ? "연락처에 숫자 7~15자리를 입력해 주세요."
        : field === "email" ? "이메일 주소를 확인해 주세요." : "이름을 입력해 주세요.";
      return { error, status: 400 };
    }

    const { name, phone, email } = info.data;
    const golf = usesGolfForm(event.title, event.registrationForm);
    if (golf && !email) return { error: "골프대회 신청에는 이메일이 필요합니다.", status: 400 };
    const answers = golf ? golfAnswers.safeParse(payload) : null;
    if (answers && !answers.success) {
      return { error: answers.error.issues[0].message, status: 400 };
    }
    const qrCode = randomUUID();
    await tx.eventRegistration.create({
      data: {
        eventId, userId, qrCode, name, phone, email: email || null,
        golfAnswers: answers ? withGolfFee(answers.data) : undefined,
      },
    });
    return { qrCode, status: 201 };
  });

  if (!result.qrCode) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  // Use the same high-resolution PNG for the dialog and the saved check-in pass.
  const qrDataUrl = await QRCode.toDataURL(result.qrCode, { type: "image/png", scale: 16 });
  return NextResponse.json({ qrDataUrl }, { status: result.status });
}
