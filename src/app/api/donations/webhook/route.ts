import { NextResponse } from "next/server";
import { z } from "zod";
import { recordCapturedDonation, validPaymentSignature } from "@/lib/donation-payment";

const capturedEvent = z.object({
  event: z.literal("payment.captured"),
  payload: z.object({
    payment: z.object({
      entity: z.object({
        id: z.string().min(1),
        order_id: z.string().min(1).nullable(),
        amount: z.number().int().positive(),
        currency: z.string().length(3),
        status: z.literal("captured"),
      }),
    }),
  }),
});

export async function POST(request: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret) return new NextResponse(null, { status: 503 });

  const raw = Buffer.from(await request.arrayBuffer());
  const signature = request.headers.get("x-razorpay-signature") ?? "";
  if (!validPaymentSignature(raw, signature, secret)) {
    return new NextResponse(null, { status: 401 });
  }

  let body;
  try {
    body = JSON.parse(raw.toString("utf8"));
  } catch {
    return new NextResponse(null, { status: 400 });
  }
  if (body?.event !== "payment.captured") return new NextResponse(null, { status: 204 });
  const parsed = capturedEvent.safeParse(body);
  if (!parsed.success) return new NextResponse(null, { status: 400 });

  const payment = parsed.data.payload.payment.entity;
  if (payment.order_id) await recordCapturedDonation({ ...payment, order_id: payment.order_id });
  return new NextResponse(null, { status: 204 });
}
