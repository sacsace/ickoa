"use client";

import Image from "next/image";
import { useState } from "react";
import { BookOpen } from "lucide-react";
import { DeferredMedia } from "@/components/ui/deferred-media";

type MagazinePdfCoverLazyProps = {
  slug: string;
  pdfUrl?: string | null;
  coverImage: string;
  alt: string;
  sizes?: string;
  defer?: boolean;
};

export function MagazinePdfCoverLazy({ slug, coverImage, pdfUrl, alt, sizes = "320px", defer }: MagazinePdfCoverLazyProps) {
  const [failedCover, setFailedCover] = useState<string>();
  const [failedPreview, setFailedPreview] = useState<string>();
  const preview = pdfUrl ? `/api/magazine-cover/${encodeURIComponent(slug)}?v=${encodeURIComponent(pdfUrl)}` : "";
  const custom = coverImage && coverImage !== failedCover;
  const src = custom ? coverImage : preview;
  if (!src || src === failedPreview) return (
    <div role="img" aria-label={alt} className="grid h-full w-full place-items-center bg-muted">
      <BookOpen className="h-8 w-8 text-muted-foreground" aria-hidden />
    </div>
  );
  return (
    <DeferredMedia eager={!defer}>
      <Image
        src={src}
        alt={alt}
        fill
        className="object-contain"
        sizes={sizes}
        unoptimized={!custom || /^https?:\/\//i.test(src)}
        onError={() => custom ? setFailedCover(src) : setFailedPreview(src)}
      />
    </DeferredMedia>
  );
}
