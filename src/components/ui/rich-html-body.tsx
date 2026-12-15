"use client";

import { useMemo, useState } from "react";
import { ImageLightbox } from "@/components/ui/image-lightbox";
import { isHtmlContent, sanitizePostHtml } from "@/lib/sanitize-html";
import { cn } from "@/lib/utils";

const defaultClassName =
  "text-sm leading-relaxed text-foreground [&_a]:text-brand [&_a]:underline [&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_h2]:mb-2 [&_h2]:mt-4 [&_h2]:text-lg [&_h2]:font-bold [&_h3]:mb-1 [&_h3]:text-base [&_h3]:font-semibold [&_img]:my-3 [&_img]:h-auto [&_img]:max-w-full [&_img]:cursor-zoom-in [&_img]:rounded-lg [&_li]:my-0.5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-2 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5";

export function RichHtmlBody({
  content,
  className,
  plainClassName,
}: {
  content: string;
  className?: string;
  plainClassName?: string;
}) {
  const [preview, setPreview] = useState<{
    images: { src: string; alt: string }[];
    index: number;
  } | null>(null);
  const html = useMemo(() => isHtmlContent(content) ? sanitizePostHtml(content) : null, [content]);

  function stepImage(step: -1 | 1) {
    setPreview((current) => {
      if (!current) return null;
      const count = current.images.length;
      return { ...current, index: (current.index + step + count) % count };
    });
  }

  if (html === null) {
    return (
      <p
        className={
          plainClassName ?? "whitespace-pre-wrap leading-relaxed text-foreground"
        }
      >
        {content}
      </p>
    );
  }

  return (
    <>
      <div
        className={cn("rich-content min-w-0 max-w-full overflow-x-auto", defaultClassName, className)}
        dangerouslySetInnerHTML={{ __html: html }}
        onClick={(e) => {
          const target = e.target;
          if (!(target instanceof HTMLImageElement)) return;
          const images = Array.from(e.currentTarget.querySelectorAll("img")).filter((img) => img.currentSrc || img.src);
          const index = images.indexOf(target);
          if (index === -1) return;
          e.preventDefault();
          setPreview({
            index,
            images: images.map((img) => ({
              src: img.currentSrc || img.src,
              alt: img.alt || "이미지 미리보기",
            })),
          });
        }}
      />
      {preview ? (
        <ImageLightbox
          {...preview.images[preview.index]}
          onStep={preview.images.length > 1 ? stepImage : undefined}
          onClose={() => setPreview(null)}
        />
      ) : null}
    </>
  );
}
