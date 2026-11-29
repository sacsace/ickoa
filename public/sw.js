self.addEventListener("push", (event) => {
  let data;
  try {
    data = event.data?.json();
  } catch {
    data = {};
  }
  event.waitUntil(self.registration.showNotification(data?.title || "KAIC", {
    body: data?.body || "새 알림이 있습니다.",
    icon: "/app-icons/kaic-192.png",
    data: { link: data?.link || "/account" },
  }));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil((async () => {
    let target = new URL("/account", self.location.origin);
    try {
      const link = new URL(event.notification.data?.link, self.location.origin);
      if (link.origin === self.location.origin) target = link;
    } catch {
      // Keep the account page as the fallback target.
    }
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const existing = windows.find((client) => client.url === target.href);
    if (existing) return existing.focus();
    return self.clients.openWindow(target.href);
  })());
});
