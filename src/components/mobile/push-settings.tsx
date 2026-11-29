"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/components/providers/locale-provider";

function pushRequest(method: string, body: object) {
  return fetch("/api/push", {
    method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}

export function PushSettings() {
  const { locale } = useLocale();
  const ko = locale === "ko";
  const [device, setDevice] = useState<{ registration: ServiceWorkerRegistration; publicKey: string | null; enabled: boolean }>();
  const [state, setState] = useState<"loading" | "unsupported" | "ready" | "failed">("loading");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState("");

  useEffect(() => {
    let active = true;
    async function load() {
      if (!("serviceWorker" in navigator) || !("PushManager" in window) || !("Notification" in window)) {
        if (active) setState("unsupported");
        return;
      }
      try {
        const [registration, config] = await Promise.all([
          navigator.serviceWorker.register("/sw.js"),
          fetch("/api/push", { cache: "no-store" }).then((response) => response.json() as Promise<{ publicKey: string | null }>),
        ]);
        const existing = await registration.pushManager.getSubscription();
        const response = existing && await pushRequest("PATCH", { endpoint: existing.endpoint });
        const enabled = !!(response && response.ok && (await response.json()).enabled);
        if (active) {
          setDevice({ registration, publicKey: config.publicKey, enabled });
          setState("ready");
        }
      } catch {
        if (active) setState("failed");
      }
    }
    void load();
    return () => { active = false; };
  }, []);

  async function toggle() {
    if (!device) return;
    setBusy(true);
    setResult("");
    try {
      if (device.enabled) {
        const subscription = await device.registration.pushManager.getSubscription();
        if (subscription) {
          const response = await pushRequest("DELETE", { endpoint: subscription.endpoint });
          if (!response.ok) throw new Error();
          await subscription.unsubscribe();
        }
        setDevice({ ...device, enabled: false });
      } else if (device.publicKey) {
        const permission = await Notification.requestPermission();
        if (permission !== "granted") {
          setResult(ko ? "기기 설정에서 알림을 허용해 주세요." : "Allow notifications in your device settings.");
          return;
        }
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription() ??
          await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: device.publicKey });
        const response = await pushRequest("POST", { ...subscription.toJSON(), locale });
        if (!response.ok) throw new Error();
        setDevice({ ...device, enabled: true });
      }
    } catch {
      setResult(ko ? "알림 설정을 변경하지 못했습니다. 다시 시도해 주세요." : "Could not update notifications. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mb-5 space-y-2 border border-border bg-card p-4" aria-labelledby="mobile-notifications">
      <h2 id="mobile-notifications" className="text-sm font-bold">{ko ? "모바일 알림" : "Mobile notifications"}</h2>
      <p className="text-sm text-muted-foreground">{ko ? "내 글에 새 댓글이 달리거나 내 댓글에 답글이 달리면 알림을 받습니다." : "Get notified when someone comments on your post or replies to your comment."}</p>
      {state === "unsupported" && <p className="text-sm">{ko ? "iPhone은 홈 화면에 앱을 추가한 뒤 앱에서 알림을 켜세요. 이 기기가 앱 설치 또는 알림을 지원하는지도 확인해 주세요." : "On iPhone, add the app to your Home Screen and enable notifications from the installed app. Check that your device supports notifications."}</p>}
      {state === "loading" && <p className="text-sm">{ko ? "알림 설정 확인 중…" : "Checking notification settings…"}</p>}
      {state === "failed" && <p className="text-sm">{ko ? "알림 설정을 불러오지 못했습니다." : "Could not load notification settings."}</p>}
      {device?.publicKey || device?.enabled ? (
        <button type="button" disabled={busy} aria-pressed={device.enabled}
          className="rounded border border-border px-3 py-2 text-sm hover:bg-muted disabled:opacity-60"
          onClick={() => void toggle()}>
          {device.enabled ? ko ? "이 기기의 알림 끄기" : "Turn off on this device" : ko ? "이 기기의 알림 켜기" : "Turn on for this device"}
        </button>
      ) : state === "ready" ? <p className="text-sm">{ko ? "현재 모바일 알림을 이용할 수 없습니다." : "Mobile notifications are currently unavailable."}</p> : null}
      {result && <p role="status" className="text-sm">{result}</p>}
    </section>
  );
}
