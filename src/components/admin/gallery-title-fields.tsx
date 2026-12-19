"use client";

import { useEffect, useState } from "react";

type SavedTitles = { title: string; titleEn: string };

export function useAlbumTranslation(title: string, saved?: SavedTitles) {
  const [composing, setComposing] = useState(false);
  const [manual, setManual] = useState<string | null>(null);
  const [retryFrom, setRetryFrom] = useState<string | null>(null);
  const [result, setResult] = useState<{ source: string; english: string | null } | null>(null);

  const source = title.trim();
  const original = source === saved?.title.trim() && retryFrom === null ? saved.titleEn : "";
  const automatic = manual === null && !original && /[가-힣]/.test(source);
  const current = result?.source === source ? result : null;
  const pending = automatic && !current;
  const failed = automatic && current?.english === null;

  useEffect(() => {
    if (!pending || composing) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/admin/gallery/translate", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: source }),
          signal: AbortSignal.any([controller.signal, AbortSignal.timeout(25_000)]),
        });
        if (!response.ok) throw new Error();
        const { titleEn } = await response.json();
        if (!titleEn || typeof titleEn !== "string") throw new Error();
        if (!controller.signal.aborted) setResult({ source, english: titleEn });
      } catch {
        if (!controller.signal.aborted) setResult({ source, english: null });
      }
    }, 450);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [source, pending, composing]);

  const fallback = failed ? retryFrom || saved?.titleEn || "" : "";
  const titleEn = manual ?? (original || (automatic ? current?.english ?? fallback : source));
  return {
    titleEn,
    pending: pending || composing,
    failed,
    canRetry: Boolean(source && (failed || manual !== null || original)),
    setComposing,
    setManual,
    retranslate() {
      setManual(null);
      setRetryFrom(titleEn);
      setResult(null);
    },
  };
}

export function GalleryTitleFields({ title, onChange, translation, editing = false }: {
  title: string;
  onChange: (value: string) => void;
  translation: ReturnType<typeof useAlbumTranslation>;
  editing?: boolean;
}) {
  const inputClass = `w-full border border-border bg-background text-sm ${editing ? "h-10 px-3" : "h-11 px-4"}`;
  return (
    <>
      <div>
        <label htmlFor="album-title" className="mb-1 block text-xs text-muted-foreground">
          {editing ? "제목" : "앨범 제목"} (한국어) *
        </label>
        <input
          id="album-title"
          value={title}
          onCompositionStart={() => translation.setComposing(true)}
          onCompositionEnd={() => translation.setComposing(false)}
          onChange={(e) => {
            if (!translation.titleEn.trim()) translation.setManual(null);
            onChange(e.target.value);
          }}
          className={inputClass}
          required
        />
      </div>
      <div>
        <div className="mb-1 flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <label htmlFor="album-title-en">{editing ? "Title" : "Album title"} (English)</label>
          {translation.canRetry ? (
            <button type="button" onClick={translation.retranslate} className="text-brand hover:underline">
              {translation.failed ? "다시 시도" : "자동 번역"}
            </button>
          ) : (
            <span role="status">{translation.pending ? "번역 중…" : "자동 번역"}</span>
          )}
        </div>
        <input
          id="album-title-en"
          value={translation.titleEn}
          onChange={(e) => translation.setManual(e.target.value)}
          aria-busy={translation.pending}
          className={inputClass}
        />
        {translation.failed && (
          <p role="alert" className="mt-1 text-xs text-red-600">
            자동 번역에 실패했습니다. 다시 시도하거나 영문 제목을 직접 입력해 주세요.
          </p>
        )}
      </div>
    </>
  );
}
