"use client";

import { useEffect } from "react";
import { X } from "lucide-react";
import { usePageSwipe } from "@/lib/use-page-swipe";

export function ImageLightbox({
  src,
  alt = "이미지 미리보기",
  onClose,
  onStep,
}: {
  src: string;
  alt?: string;
  onClose: () => void;
  onStep?: (step: -1 | 1) => void;
}) {
  const swipe = usePageSwipe(onStep);

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft") onStep?.(-1);
      if (e.key === "ArrowRight") onStep?.(1);
    }
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose, onStep]);

  return (
    <div
      role="dialog"
      aria-modal
      aria-label={alt}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/80 p-4"
      {...swipe}
      onClick={onClose}
    >
      <button
        type="button"
        aria-label="닫기"
        className="absolute right-4 top-4 inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20"
        onClick={onClose}
      >
        <X className="h-5 w-5" />
      </button>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        className="max-h-[90vh] max-w-[min(1200px,96vw)] object-contain shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      />
    </div>
  );
}
