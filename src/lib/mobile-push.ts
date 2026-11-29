import { sendNotification } from "web-push";
import { prisma } from "@/lib/prisma";

export function pushConfiguration() {
  const publicKey = process.env.WEB_PUSH_PUBLIC_KEY;
  const privateKey = process.env.WEB_PUSH_PRIVATE_KEY;
  const subject = process.env.WEB_PUSH_SUBJECT;
  return publicKey && privateKey && subject ? { publicKey, privateKey, subject } : null;
}

export function isPushEndpoint(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.port && !url.username && !url.password &&
      (["fcm.googleapis.com", "updates.push.services.mozilla.com", "web.push.apple.com"].includes(url.hostname) ||
        url.hostname.endsWith(".push.apple.com") || url.hostname.endsWith(".notify.windows.com"));
  } catch {
    return false;
  }
}

export async function sendMobilePush(userId: string, link: string, title: string, englishTitle: string) {
  const vapidDetails = pushConfiguration();
  if (!vapidDetails) return;

  const subscriptions = await prisma.pushSubscription.findMany({ where: { userId } });
  await Promise.allSettled(subscriptions.map(async (subscription) => {
    try {
      await sendNotification({
        endpoint: subscription.endpoint,
        keys: { p256dh: subscription.p256dh, auth: subscription.auth },
      }, JSON.stringify({
        title: subscription.locale === "en" ? englishTitle : title,
        body: subscription.locale === "en" ? "Open KAIC to view the conversation." : "첸나이 한인회 앱에서 대화를 확인하세요.",
        link,
      }), { vapidDetails, TTL: 3600, timeout: 5000 });
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) {
        await prisma.pushSubscription.deleteMany({
          where: { endpoint: subscription.endpoint, userId, updatedAt: subscription.updatedAt },
        });
      } else {
        console.warn("Mobile push delivery failed", status ?? "network error");
      }
    }
  }));
}
