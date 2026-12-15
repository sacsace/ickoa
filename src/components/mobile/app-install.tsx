"use client";

import { useEffect, useId, useRef, useState } from "react";
import Image from "next/image";
import { EllipsisVertical, Share, SquarePlus, X } from "lucide-react";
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

  const ios = platform === "ios";
  const MenuIcon = ios ? Share : EllipsisVertical;

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      aria-describedby={descriptionId}
      onCancel={(event) => { event.preventDefault(); dismiss(); }}
      onClick={(event) => { if (event.target === event.currentTarget) dismiss(); }}
      className="fixed inset-x-0 top-auto bottom-0 mx-auto mb-0 max-h-[95dvh] w-full max-w-lg overflow-y-auto overscroll-contain rounded-t-[20px] border-0 bg-card p-0 text-card-foreground backdrop:touch-none backdrop:bg-black/35 motion-safe:transition-transform motion-safe:duration-200 motion-safe:ease-out motion-safe:starting:translate-y-6"
    >
      <div className="px-5 pt-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] break-keep">
        <div className="flex items-center gap-3">
          <Image src="/app-icons/kaic-192.png" alt="" width={48} height={48} unoptimized className="shrink-0 rounded-full bg-white" />
          <div className="flex-1">
            <h2 id={titleId} tabIndex={-1} className="font-display text-lg font-bold leading-snug outline-none">
              {ko ? "첸나이 한인회 앱" : "KAIC app"}
            </h2>
            <p id={descriptionId} className="mt-0.5 text-sm text-muted-foreground">
              {ko ? "홈 화면에서 바로 열기" : "Add to Home Screen"}
            </p>
          </div>
          <button
            type="button"
            aria-label={ko ? "닫기" : "Close"}
            className="-mr-3 grid size-12 shrink-0 place-items-center rounded-full text-muted-foreground active:bg-muted focus-visible:outline-2 focus-visible:outline-brand"
            onClick={dismiss}
          >
            <X aria-hidden="true" className="size-5" />
          </button>
        </div>
        {prompt ? (
          <div className="mt-5 flex gap-2.5">
            <Button
              type="button"
              variant="secondary"
              className="h-12 flex-1 rounded-lg px-2 text-base active:opacity-75"
              onClick={dismiss}
            >
              {ko ? "나중에" : "Not now"}
            </Button>
            <Button
              type="button"
              className="h-12 flex-[2] rounded-lg px-2 text-base text-background active:opacity-75"
              disabled={busy}
              onClick={() => void install()}
            >
              {busy ? (ko ? "설치 확인 중…" : "Please wait…") : (ko ? "앱 설치" : "Install app")}
            </Button>
          </div>
        ) : (
          <ol className="mt-4 space-y-3 border-t border-border pt-4 text-[15px] leading-6">
            <li className="flex items-start gap-3">
              <MenuIcon aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand" />
              <span>
                {ios
                  ? ko ? <>Safari에서 <strong>공유</strong> 버튼을 누르세요.</> : <>Tap <strong>Share</strong> in Safari.</>
                  : ko ? <>브라우저 <strong>메뉴</strong>를 여세요.</> : <>Open the browser <strong>menu</strong>.</>}
              </span>
            </li>
            <li className="flex items-start gap-3">
              <SquarePlus aria-hidden="true" className="mt-0.5 size-5 shrink-0 text-brand" />
              <span>
                {ko ? (
                  <>{!ios && <><strong>앱 설치</strong> 또는 </>}<strong>‘홈 화면에 추가’</strong>를 선택하세요.</>
                ) : (
                  <>Select {!ios && <><strong>Install app</strong> or </>}<strong>Add to Home Screen</strong>.</>
                )}
              </span>
            </li>
          </ol>
        )}
      </div>
    </dialog>
  );
}
