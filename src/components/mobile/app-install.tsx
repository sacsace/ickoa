"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/components/providers/locale-provider";

type InstallPrompt = Event & { prompt: () => Promise<{ outcome: string }> };

export function AppInstall() {
  const { locale } = useLocale();
  const ko = locale === "ko";
  const [prompt, setPrompt] = useState<InstallPrompt>();
  const [manual, setManual] = useState<"ios" | "android">();
  const [showHelp, setShowHelp] = useState(false);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)");
    const detect = () => {
      const installed = standalone.matches || (navigator as Navigator & { standalone?: boolean }).standalone;
      const ios = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
      setManual(installed ? undefined : ios ? "ios" : /Android/.test(navigator.userAgent) ? "android" : undefined);
    };
    const offer = (event: Event) => {
      event.preventDefault();
      setPrompt(event as InstallPrompt);
    };
    const installed = () => { setPrompt(undefined); setManual(undefined); };
    detect();
    window.addEventListener("beforeinstallprompt", offer);
    window.addEventListener("appinstalled", installed);
    standalone.addEventListener("change", detect);
    if ("serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
    return () => {
      window.removeEventListener("beforeinstallprompt", offer);
      window.removeEventListener("appinstalled", installed);
      standalone.removeEventListener("change", detect);
    };
  }, []);

  if (!prompt && !manual) return null;
  return (
    <aside className="flex flex-wrap items-center justify-center gap-2 border-b border-border bg-card px-4 py-2 text-sm">
      <button type="button" className="font-medium text-brand underline" onClick={async () => {
        if (!prompt) { setShowHelp((value) => !value); return; }
        try {
          const { outcome } = await prompt.prompt();
          if (outcome === "accepted") setManual(undefined);
        } catch {
          setShowHelp(true);
        } finally {
          setPrompt(undefined);
        }
      }}>{ko ? "앱 설치" : "Install app"}</button>
      {showHelp && manual && <p className="text-muted-foreground">
        {manual === "ios"
          ? ko ? "Safari에서 공유 버튼을 누른 후 ‘홈 화면에 추가’를 선택하세요." : "In Safari, tap Share, then Add to Home Screen."
          : ko ? "브라우저 메뉴에서 ‘앱 설치’ 또는 ‘홈 화면에 추가’를 선택하세요." : "In your browser menu, select Install app or Add to Home screen."}
      </p>}
    </aside>
  );
}
