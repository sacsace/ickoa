"use client";

import Image, { type ImageProps } from "next/image";
import { useState } from "react";
import { DeferredMedia } from "@/components/ui/deferred-media";
import { Play } from "lucide-react";
import { isGalleryVideo } from "@/lib/gallery-images";

function VideoPreview({ src, alt }: { src: string; alt: string }) {
  return (
    <>
      <video src={src.split("#")[0] + "#t=0.1"} muted playsInline preload="metadata"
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
  // Use responsive, cached Next.js previews. Fall back to the original if conversion fails.
  const original = props.unoptimized || !canOptimize(src) || failed === src;
  return (
    <DeferredMedia eager={props.loading === "eager" || props.priority || !props.fill}>
      {isGalleryVideo(src) ? <VideoPreview key={src} src={src} alt={alt} /> : (
        <Image src={src} alt={alt} {...props} unoptimized={original}
          onError={original ? props.onError : () => setFailed(src)} />
      )}
    </DeferredMedia>
  );
}
