import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { eventAccountId } from "@/lib/event-roster";
import { z } from "zod";

const scan = z.object({
  qrCode: z.string().trim().min(1).max(128),
  eventId: z.string().trim().min(1).max(128).optional(),
  action: z.enum(["verify", "checkin"]).default("checkin"),
});

export async function POST(request: Request) {
  const createdById = await eventAccountId();
  if (!createdById) return NextResponse.json({ error: "로그인해 주세요." }, { status: 401 });

  const input = scan.safeParse(await request.json().catch(() => null));
  if (!input.success) return NextResponse.json({ error: "QR 코드를 확인해 주세요." }, { status: 400 });
  const { qrCode, eventId, action } = input.data;
  const where = { qrCode, eventId, event: { createdById } };
  const registration = await prisma.eventRegistration.findFirst({
    where,
    select: {
      name: true, checkedIn: true,
      event: { select: { title: true } },
      user: { select: { name: true } },
    },
  });
  if (!registration) {
    const error = eventId ? "이 행사에 등록된 QR 코드가 아닙니다." : "직접 만든 행사에 등록된 QR 코드만 확인할 수 있습니다.";
    return NextResponse.json({ error }, { status: 404 });
  }
  const result = {
    name: registration.name ?? registration.user.name ?? "이름 없음",
    event: registration.event,
    checkedIn: registration.checkedIn,
  };
  if (action === "verify") return NextResponse.json(result);

  // Repeat both ownership and status predicates at write time, including for concurrent scans.
  const updated = await prisma.eventRegistration.updateMany({
    where: { ...where, checkedIn: false },
    data: { checkedIn: true },
  });
  if (updated.count === 0) {
    return NextResponse.json({ error: "이미 체크인한 참가자입니다." }, { status: 400 });
  }

  return NextResponse.json({ ...result, checkedIn: true });
}
