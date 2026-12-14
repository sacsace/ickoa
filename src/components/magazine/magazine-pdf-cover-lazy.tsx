"use client";

import dynamic from "next/dynamic";
import Image from "next/image";
import { useState } from "react";

const MagazinePdfCover = dynamic(
  () =>
    import("@/components/magazine/magazine-pdf-cover").then(
      (m) => m.MagazinePdfCover,
    ),
  { ssr: false },
);

type MagazinePdfCoverLazyProps = {
  pdfUrl?: string | null;
  coverImage: string;
  alt: string;
  sizes?: string;
};

/** An explicit cover takes priority. Load PDF.js only when there is no usable image. */
export function MagazinePdfCoverLazy({ coverImage, pdfUrl, alt, sizes = "320px" }: MagazinePdfCoverLazyProps) {
  const [failedImage, setFailedImage] = useState<string>();
  if (coverImage && coverImage !== failedImage) {
    return (
      <Image
        src={coverImage}
        alt={alt}
        fill
        className="object-contain"
        sizes={sizes}
        unoptimized={/^https?:\/\//i.test(coverImage)}
        onError={() => setFailedImage(coverImage)}
      />
    );
  }
  return pdfUrl ? <MagazinePdfCover key={pdfUrl} pdfUrl={pdfUrl} alt={alt} /> : null;
}
