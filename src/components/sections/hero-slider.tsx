"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { HeroSlideData } from "@/data/hero";

const AUTOPLAY_MS = 6000;

type HeroSliderProps = {
  slides: HeroSlideData[];
  onSlideChange?: (index: number) => void;
  /** Fit image tightly inside a portal content box */
  variant?: "full" | "portal";
};

function HeroSlideMedia({
  slide,
  active,
  priority,
  variant,
  onReady,
}: {
  slide: HeroSlideData;
  active: boolean;
  priority?: boolean;
  variant: "full" | "portal";
  onReady: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (active) {
      void video.play().catch(() => undefined);
    } else {
      video.pause();
    }
  }, [active]);

  const fitClass =
    variant === "portal"
      ? "object-cover object-center"
      : "object-cover object-[center_35%]";

  if (slide.mediaType === "VIDEO") {
    return (
      <video
        ref={videoRef}
        src={slide.mediaUrl}
        preload="auto"
        onLoadedData={onReady}
        muted
        loop
        playsInline
        className={cn("absolute inset-0 h-full w-full", fitClass)}
      />
    );
  }

  return (
    <Image
      src={slide.mediaUrl}
      alt={slide.caption ?? "KAIC hero"}
      fill
      fetchPriority={priority ? "high" : "auto"}
      loading="eager"
      onLoad={onReady}
      className={fitClass}
      quality={75}
      sizes={variant === "portal" ? "(max-width:1023px) calc(100vw - 2rem), (max-width:1356px) calc(100vw - 328px), 1028px" : "100vw"}
      unoptimized={slide.mediaUrl.startsWith("http")}
    />
  );
}

export function HeroSlider({
  slides,
  onSlideChange,
  variant = "full",
}: HeroSliderProps) {
  const [current, setCurrent] = useState(0);
  const [visible, setVisible] = useState(0);
  const [prepared, setPrepared] = useState(() => new Set([0]));
  const ready = useRef(new Set<number>());
  const [paused, setPaused] = useState(false);
  const count = slides.length;
  const isPortal = variant === "portal";

  const show = useCallback((index: number) => {
    setVisible(index);
    onSlideChange?.(index);
  }, [onSlideChange]);

  const prepare = useCallback((index: number) => {
    setPrepared((prev) => prev.has(index) ? prev : new Set(prev).add(index));
  }, []);

  const goTo = useCallback(
    (index: number) => {
      if (count === 0) return;
      const nextIndex = ((index % count) + count) % count;
      setCurrent(nextIndex);
      prepare(nextIndex);
      if (ready.current.has(nextIndex)) show(nextIndex);
    },
    [count, prepare, show],
  );

  const next = useCallback(() => goTo(current + 1), [current, goTo]);
  const prev = useCallback(() => goTo(current - 1), [current, goTo]);

  useEffect(() => {
    if (count <= 1 || paused) return;
    // Keep the first paint free of competing slides, then warm only the next one.
    const warm = setTimeout(() => prepare((current + 1) % count), AUTOPLAY_MS - 1800);
    const timer = setTimeout(next, AUTOPLAY_MS);
    return () => {
      clearTimeout(warm);
      clearTimeout(timer);
    };
  }, [count, current, paused, next, prepare]);

  if (count === 0) return null;

  return (
    <div
      className="absolute inset-0 overflow-hidden bg-muted"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      {slides.map((slide, i) => prepared.has(i) && (
        <div
          key={slide.id}
          className={cn(
            "absolute inset-0 transition-opacity duration-500 ease-in-out",
            i === visible ? "opacity-100" : "pointer-events-none opacity-0",
          )}
          aria-hidden={i !== visible}
        >
          {slide.link && i === visible ? (
            <Link href={slide.link} className="absolute inset-0 z-[1]">
              <span className="sr-only">{slide.caption ?? "슬라이드 링크"}</span>
            </Link>
          ) : null}
          <HeroSlideMedia
            slide={slide}
            active={i === visible}
            onReady={() => {
              ready.current.add(i);
              if (i === current && i !== visible) show(i);
            }}
            priority={i === 0}
            variant={variant}
          />
        </div>
      ))}

      {count > 1 && (
        <>
          <button
            type="button"
            onClick={prev}
            className={cn(
              "absolute top-1/2 z-20 -translate-y-1/2 bg-black/35 text-white transition hover:bg-black/55",
              isPortal ? "left-2 p-1.5" : "left-3 p-2.5 md:left-6",
            )}
            aria-label="이전 슬라이드"
          >
            <ChevronLeft className={isPortal ? "h-4 w-4" : "h-5 w-5"} />
          </button>
          <button
            type="button"
            onClick={next}
            className={cn(
              "absolute top-1/2 z-20 -translate-y-1/2 bg-black/35 text-white transition hover:bg-black/55",
              isPortal ? "right-2 p-1.5" : "right-3 p-2.5 md:right-6",
            )}
            aria-label="다음 슬라이드"
          >
            <ChevronRight className={isPortal ? "h-4 w-4" : "h-5 w-5"} />
          </button>

          <div
            className={cn(
              "absolute z-20 flex gap-1.5",
              isPortal ? "bottom-3 right-3" : "bottom-8 right-4 md:bottom-10 md:right-8",
            )}
          >
            {slides.map((slide, i) => (
              <button
                key={slide.id}
                type="button"
                onClick={() => goTo(i)}
                className={cn(
                  "transition-all",
                  isPortal ? "h-1.5 rounded-full" : "h-px",
                  i === visible
                    ? isPortal
                      ? "w-5 bg-white"
                      : "w-8 bg-white"
                    : isPortal
                      ? "w-1.5 bg-white/55 hover:bg-white/80"
                      : "w-4 bg-white/45 hover:bg-white/70",
                )}
                aria-label={`슬라이드 ${i + 1}`}
                aria-current={i === visible}
              />
            ))}
          </div>
        </>
      )}
    </div>
  );
}
