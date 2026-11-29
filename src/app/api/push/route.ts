import { z } from "zod";
import { auth } from "@/lib/auth";
import { getSiteUser } from "@/lib/session-kind";
import { isPushEndpoint, pushConfiguration } from "@/lib/mobile-push";
import { prisma } from "@/lib/prisma";

const endpoint = z.string().max(2048).refine(isPushEndpoint);
const endpointPayload = z.object({ endpoint });
const subscriptionPayload = endpointPayload.extend({
  keys: z.object({
    p256dh: z.string().regex(/^[\w-]{87}$/),
    auth: z.string().regex(/^[\w-]{22}$/),
  }),
  locale: z.enum(["ko", "en"]),
});

async function readPayload(request: Request) {
  const mediaType = request.headers.get("content-type")?.split(";")[0]?.trim();
  return mediaType === "application/json" ? request.json().catch(() => null) : null;
}

export async function GET() {
  return Response.json({ publicKey: pushConfiguration()?.publicKey ?? null });
}

export async function PATCH(request: Request) {
  const user = getSiteUser(await auth());
  if (!user) return new Response(null, { status: 401 });
  const parsed = endpointPayload.safeParse(await readPayload(request));
  if (!parsed.success) return new Response(null, { status: 400 });
  const enabled = !!await prisma.pushSubscription.findFirst({
    where: { endpoint: parsed.data.endpoint, userId: user.id },
    select: { endpoint: true },
  });
  return Response.json({ enabled });
}

export async function POST(request: Request) {
  const user = getSiteUser(await auth());
  if (!user) return new Response(null, { status: 401 });
  if (!pushConfiguration()) return new Response(null, { status: 503 });
  const parsed = subscriptionPayload.safeParse(await readPayload(request));
  if (!parsed.success) return new Response(null, { status: 400 });

  const { endpoint, keys, locale } = parsed.data;
  const data = { userId: user.id, ...keys, locale };
  await prisma.pushSubscription.upsert({
    where: { endpoint },
    create: { endpoint, ...data },
    update: data,
  });
  return new Response(null, { status: 204 });
}

export async function DELETE(request: Request) {
  const user = getSiteUser(await auth());
  if (!user) return new Response(null, { status: 401 });
  const parsed = endpointPayload.safeParse(await readPayload(request));
  if (!parsed.success) return new Response(null, { status: 400 });

  await prisma.pushSubscription.deleteMany({
    where: { endpoint: parsed.data.endpoint, userId: user.id },
  });
  return new Response(null, { status: 204 });
}
