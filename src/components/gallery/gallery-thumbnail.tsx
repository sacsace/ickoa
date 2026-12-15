"use client";

import Image, { type ImageProps } from "next/image";
import { useEffect, useRef, useState } from "react";
import { Play } from "lucide-react";
import { isGalleryVideo } from "@/lib/gallery-images";

function VideoPreview({ src, alt }: { src: string; alt: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    const load = () => { video.src = src.split("#")[0] + "#t=0.1"; };
    if (!("IntersectionObserver" in window)) {
      load();
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      observer.disconnect();
      load();
    }, { rootMargin: "300px" });
    observer.observe(video);
    return () => observer.disconnect();
  }, [src]);
  return (
    <>
      <video ref={ref} muted playsInline preload="metadata"
        aria-label={alt || "동영상"} className="pointer-events-none absolute inset-0 h-full w-full bg-black object-cover" />
      <span className="pointer-events-none absolute inset-0 grid place-items-center" aria-hidden>
        <Play className="size-10 rounded-full bg-black/60 fill-white p-2.5 text-white" />
      </span>
    </>
  );
}

function canOptimize(src: string) {
  const bucket = process.env.NEXT_PUBLIC_GALLERY_BUCKET_HOST;
  return (src.startsWith("/") && !src.startsWith("//")) ||
    src.startsWith("https://images.unsplash.com/") ||
    Boolean(bucket && src.startsWith(`https://${bucket}/uploads/`));
}

export function GalleryThumbnail({ src, alt, ...props }: Omit<ImageProps, "src"> & { src: string }) {
  const [failed, setFailed] = useState("");
  if (isGalleryVideo(src)) return <VideoPreview key={src} src={src} alt={alt} />;
  // Use responsive, cached Next.js previews. Fall back to the original if conversion fails.
  const original = props.unoptimized || !canOptimize(src) || failed === src;
  return <Image src={src} alt={alt} {...props} unoptimized={original}
    onError={original ? props.onError : () => setFailed(src)} />;
}
