"use client";

import { useEffect, useRef, useState } from "react";
import { pdfjs } from "react-pdf";
import { BookOpen } from "lucide-react";

pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

export function MagazinePdfCover({ pdfUrl, alt }: { pdfUrl: string; alt: string }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let cancelled = false;
    let task: ReturnType<typeof pdfjs.getDocument> | undefined;

    async function draw(target: HTMLCanvasElement) {
      try {
        task = pdfjs.getDocument({ url: pdfUrl, disableAutoFetch: true, disableStream: true });
        const doc = await task.promise;
        if (cancelled) return;
        const page = await doc.getPage(1);
        if (cancelled) return;

        const base = page.getViewport({ scale: 1 });
        const scale = Math.min(900 / base.width, 1280 / base.height, 2.2);
        const viewport = page.getViewport({ scale });
        target.width = Math.ceil(viewport.width);
        target.height = Math.ceil(viewport.height);
        await page.render({ canvas: target, viewport }).promise;
        if (!cancelled) setStatus("ready");
      } catch {
        if (!cancelled) setStatus("error");
      } finally {
        if (!cancelled) await task?.destroy();
      }
    }

    // Avoid opening every PDF in the archive at once.
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting || cancelled) return;
      observer.disconnect();
      void draw(canvas);
    }, { rootMargin: "300px" });
    observer.observe(canvas);
    return () => {
      cancelled = true;
      observer.disconnect();
      if (task && !task.destroyed) void task.destroy();
    };
  }, [pdfUrl]);

  if (status === "error") {
    return (
      <div role="img" aria-label={alt} className="grid h-full w-full place-items-center bg-muted">
        <BookOpen className="h-8 w-8 text-muted-foreground" aria-hidden />
      </div>
    );
  }

  return (
    <canvas
      ref={canvasRef}
      role="img"
      aria-label={alt}
      aria-busy={status === "loading"}
      className="absolute inset-0 h-full w-full bg-white object-contain"
    />
  );
}
