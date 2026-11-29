import { createHmac, timingSafeEqual } from "node:crypto";
import { prisma } from "@/lib/prisma";

export function validPaymentSignature(message: Buffer | string, signature: string, secret: string) {
  if (!/^[a-f\d]{64}$/i.test(signature)) return false;
  const expected = createHmac("sha256", secret).update(message).digest();
  return timingSafeEqual(expected, Buffer.from(signature, "hex"));
}

type CapturedPayment = {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
};

export async function recordCapturedDonation(payment: CapturedPayment, donationId?: string) {
  const donation = await prisma.donation.findUnique({
    where: { razorpayOrderId: payment.order_id },
  });
  if (!donation) return null;
  if ((donationId && donation.id !== donationId) ||
      donation.amount !== payment.amount || donation.currency !== payment.currency) return null;

  const result = await prisma.donation.updateMany({
    where: { id: donation.id, status: "pending", razorpayPaymentId: null },
    data: { status: "paid", razorpayPaymentId: payment.id },
  });
  if (result.count === 1) return donation.amount / 100;

  const current = await prisma.donation.findUnique({
    where: { id: donation.id },
    select: { status: true, razorpayPaymentId: true },
  });
  return current?.status === "paid" && current.razorpayPaymentId === payment.id
    ? donation.amount / 100
    : null;
}
