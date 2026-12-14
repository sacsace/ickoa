"use client";

import { useState } from "react";
import { GalleryThumbnail } from "./gallery-thumbnail";
import { isGalleryVideo } from "@/lib/gallery-images";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AnimatePresence } from "framer-motion";
import { useLocale } from "@/components/providers/locale-provider";
import { Lightbox } from "@/components/gallery/photo-album";
import type { GalleryAlbum } from "@/data/gallery";
import { ListSearchInput } from "@/components/ui/list-search";
import { matchesQuery } from "@/lib/list-search";

export function AlbumDetailClient({ album }: { album: GalleryAlbum }) {
  const { locale } = useLocale();
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [query, setQuery] = useState("");
  const photos = album.photos.filter((photo) => matchesQuery(query, photo.caption, photo.date));

  const title = locale === "ko" ? album.title : album.titleEn;
  const desc = locale === "ko" ? album.description : album.descriptionEn;

  return (
    <div className="mx-auto max-w-6xl px-4 py-24 md:px-8">
      <Link
        href="/gallery"
        className="mb-8 inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Gallery
      </Link>

      <h1 className="text-4xl font-semibold tracking-tight md:text-5xl">{title}</h1>
      {album.albumDate && <time dateTime={album.albumDate} className="mt-3 block text-sm text-muted-foreground">{album.albumDate}</time>}
      <p className="mt-3 text-muted-foreground">{desc}</p>

      <div className="my-5 ml-auto max-w-md">
        <ListSearchInput query={query} onQueryChange={(value) => {
          setLightboxIdx(null);
          setQuery(value);
        }} placeholder={locale === "ko" ? "사진·동영상 설명, 날짜 검색" : "Search by caption or date"} />
      </div>
      {!photos.length && (
        <p className="py-12 text-center text-sm text-muted-foreground">
          {locale === "ko" ? "검색 결과가 없습니다." : "No results found."}
        </p>
      )}
      <div className="columns-2 gap-3 md:columns-3 md:gap-4">
        {photos.map((photo, i) => (
          <button
            key={photo.id}
            aria-label={photo.caption || (isGalleryVideo(photo.src)
              ? (locale === "ko" ? "동영상 재생" : "Play video")
              : (locale === "ko" ? "사진 보기" : "View photo")) + ` ${i + 1}`}
            onClick={() => setLightboxIdx(i)}
            className="group mb-3 block w-full break-inside-avoid md:mb-4"
          >
            <div className={`relative w-full overflow-hidden rounded-xl md:rounded-2xl ${i % 3 === 0 ? "aspect-[3/4]" : "aspect-square"}`}>
              <GalleryThumbnail
                src={photo.src}
                alt={photo.caption}
                fill
                unoptimized={
                  photo.src.startsWith("/gallery/") ||
                  photo.src.startsWith("/uploads/") ||
                  photo.src.startsWith("/history/")
                }
                className="object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                sizes="(max-width:768px) 50vw, 33vw"
              />
            </div>
            <p className="mt-2 text-left text-xs text-muted-foreground">{photo.caption}</p>
          </button>
        ))}
      </div>

      <AnimatePresence>
        {lightboxIdx !== null && (
          <Lightbox
            photos={photos}
            index={lightboxIdx}
            onClose={() => setLightboxIdx(null)}
            onPrev={() => setLightboxIdx((i) => (i! - 1 + photos.length) % photos.length)}
            onNext={() => setLightboxIdx((i) => (i! + 1) % photos.length)}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
