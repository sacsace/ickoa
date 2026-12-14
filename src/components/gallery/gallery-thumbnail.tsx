import Image, { type ImageProps } from "next/image";
import { Play } from "lucide-react";
import { isGalleryVideo } from "@/lib/gallery-images";

export function GalleryThumbnail({ src, alt, ...props }: Omit<ImageProps, "src"> & { src: string }) {
  if (!isGalleryVideo(src)) {
    return <Image src={src} alt={alt} {...props}
      unoptimized={props.unoptimized || src.startsWith("/uploads/") || src.startsWith("http")} />;
  }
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
