import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { adminHasRole } from "@/lib/session-kind";

export async function POST(request: Request) {
  const session = await auth();
  if (!adminHasRole(session, ["SUPER_ADMIN", "EVENT_ADMIN"])) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const payload = await request.json().catch(() => null);
  const qrCode = typeof payload?.qrCode === "string" ? payload.qrCode.trim() : "";
  if (!qrCode) return NextResponse.json({ error: "Invalid QR code" }, { status: 400 });

  // qrCode is unique. Only one concurrent scan can change checkedIn from false to true.
  const [result, registration] = await prisma.$transaction([
    prisma.eventRegistration.updateMany({
      where: { qrCode, checkedIn: false },
      data: { checkedIn: true },
    }),
    prisma.eventRegistration.findUnique({
      where: { qrCode },
      include: {
        event: true,
        user: { select: { id: true, name: true, email: true } },
      },
    }),
  ]);

  if (!registration) {
    return NextResponse.json({ error: "Invalid QR code" }, { status: 404 });
  }

  if (result.count === 0) {
    return NextResponse.json({ error: "Already checked in", registration }, { status: 400 });
  }

  return NextResponse.json(registration);
}
