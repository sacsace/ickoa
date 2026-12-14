"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { X } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { Button } from "@/components/ui/button";

type InstallPrompt = Event & { prompt: () => Promise<unknown> };
type Platform = "ios" | "android";
const dismissedKey = "kaic-app-install-dismissed";

export function getPhonePlatform(userAgent: string): Platform | undefined {
  if (/\b(?:iPad|iPod|Tablet)\b/i.test(userAgent)) return;
  if (/\biPhone\b/i.test(userAgent)) return "ios";
  if (/\bAndroid\b/i.test(userAgent) && /\bMobile\b/i.test(userAgent)) return "android";
}

function wasDismissed() {
  try {
    return sessionStorage.getItem(dismissedKey) === "1";
  } catch {
    return false;
  }
}

function rememberDismissal() {
  try {
    sessionStorage.setItem(dismissedKey, "1");
  } catch {
    // Storage is optional. The dialog can still close for the current visit.
  }
}

export function AppInstall() {
  const { locale } = useLocale();
  const ko = locale === "ko";
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const descriptionId = useId();
  const [prompt, setPrompt] = useState<InstallPrompt>();
  const [platform, setPlatform] = useState<Platform>();
  const [dismissed, setDismissed] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }

    const mobilePlatform = getPhonePlatform(navigator.userAgent);
    if (!mobilePlatform) return;

    const appMode = window.matchMedia(
      "(display-mode: standalone), (display-mode: minimal-ui), (display-mode: fullscreen)",
    );
    function isAppWindow() {
      return appMode.matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    }

    function detect() {
      setPlatform(isAppWindow() || wasDismissed() ? undefined : mobilePlatform);
    }

    function offer(event: Event) {
      if (isAppWindow()) return;
      event.preventDefault();
      if (!wasDismissed()) setPrompt(event as InstallPrompt);
    }

    function onInstalled() {
      rememberDismissal();
      setDismissed(true);
      setPrompt(undefined);
    }

    detect();
    window.addEventListener("beforeinstallprompt", offer);
    window.addEventListener("appinstalled", onInstalled);
    appMode.addEventListener("change", detect);
    return () => {
      window.removeEventListener("beforeinstallprompt", offer);
      window.removeEventListener("appinstalled", onInstalled);
      appMode.removeEventListener("change", detect);
    };
  }, []);

  const visible = !!platform && !dismissed;
  useEffect(() => {
    const panel = dialog.current;
    if (!visible || !panel) return;
    panel.showModal();
    return () => panel.close();
  }, [visible]);

  function dismiss() {
    rememberDismissal();
    setDismissed(true);
    setPrompt(undefined);
  }

  async function install() {
    if (!prompt || busy) return;
    setBusy(true);
    try {
      await prompt.prompt();
      dismiss();
    } catch {
      // The manual instructions become available after clearing the native prompt.
    } finally {
      setBusy(false);
      setPrompt(undefined);
    }
  }

  if (!visible) return null;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-2xl border border-border bg-card p-6 text-card-foreground shadow-xl backdrop:bg-black/50"
    >
      <div className="flex items-start justify-between">
        <Image src="/app-icons/kaic-192.png" alt="" width={52} height={52} unoptimized className="rounded-xl" />
        <button
          type="button"
          aria-label={ko ? "닫기" : "Close"}
          className="-mr-2 -mt-2 grid size-11 place-items-center rounded-full text-muted-foreground hover:bg-muted"
          onClick={dismiss}
        >
          <X aria-hidden="true" className="size-5" />
        </button>
      </div>
      <h2 id={titleId} className="mt-4 text-xl font-bold">
        {ko ? "첸나이 한인회 앱 설치" : "Install the KAIC app"}
      </h2>
      <p id={descriptionId} className="mt-2 text-sm leading-relaxed text-muted-foreground">
        {ko ? "스마트폰 홈 화면에서 한인회 공지와 소식을 바로 확인하세요."
          : "Open KAIC news and announcements directly from your Home Screen."}
      </p>
      {!prompt && (
        <p className="mt-4 rounded-lg bg-muted p-3 text-sm leading-relaxed">
          {platform === "ios"
            ? ko ? "Safari에서 공유 버튼을 누른 후 ‘홈 화면에 추가’를 선택하세요." : "In Safari, tap Share, then Add to Home Screen."
            : ko ? "브라우저 메뉴에서 ‘앱 설치’ 또는 ‘홈 화면에 추가’를 선택하세요." : "In your browser menu, select Install app or Add to Home screen."}
        </p>
      )}
      <div className="mt-5 flex gap-2">
        {prompt ? (
          <>
            <Button type="button" size="lg" variant="ghost" onClick={dismiss}>
              {ko ? "나중에" : "Not now"}
            </Button>
            <Button type="button" size="lg" className="flex-1" disabled={busy} onClick={() => void install()}>
              {ko ? "앱 설치" : "Install app"}
            </Button>
          </>
        ) : (
          <Button type="button" size="lg" className="w-full" onClick={dismiss}>
            {ko ? "확인" : "Got it"}
          </Button>
        )}
      </div>
    </dialog>
  );
}
