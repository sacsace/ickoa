"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowUpRight, X, ChevronLeft, ChevronRight } from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { SectionHeader, FadeIn, SectionShell } from "@/components/ui/motion";
import { galleryAlbums as defaultAlbums, type GalleryAlbum, type GalleryAlbumPreview } from "@/data/gallery";
import { cn } from "@/lib/utils";
import { ListSearchInput } from "@/components/ui/list-search";
import { matchesQuery } from "@/lib/list-search";
import { isGalleryVideo } from "@/lib/gallery-images";
import { usePageSwipe } from "@/lib/use-page-swipe";
import { GalleryThumbnail } from "./gallery-thumbnail";
import { OwnEntry } from "@/components/ui/own-entry";

const GALLERY_CATEGORIES = ["life", "ickoa", "clubs"] as const;

const categoryLabels = {
  ko: { life: "첸나이 생활", korea: "Korea", ickoa: "한인회 행사", clubs: "동호회 활동" },
  en: { life: "Chennai Life", korea: "Korea", ickoa: "KAIC Events", clubs: "Clubs & Sports" },
};

const bentoSpans = [
  "md:col-span-2 md:row-span-2",
  "md:col-span-1 md:row-span-1",
  "md:col-span-1 md:row-span-2",
  "md:col-span-2 md:row-span-1",
];

function AlbumTile({ album, locale, span, eager }: {
  album: GalleryAlbumPreview | GalleryAlbum;
  locale: "ko" | "en";
  span?: string;
  eager?: boolean;
}) {
  const title = locale === "ko" ? album.title : album.titleEn;
  const coverSrc = album.cover || ("photos" in album && album.photos[0]?.src) || "/image/hero-community.jpg";
  const count = "photos" in album ? album.photos.length : album.photoCount;

  return (
    <Link href={`/gallery/${album.id}`} prefetch={false} className={cn("group block min-h-[200px]", span)}>
      <div className="relative h-full min-h-[200px] overflow-hidden border border-border bg-muted">
        <GalleryThumbnail
          src={coverSrc}
          alt={title}
          fill
          loading={eager ? "eager" : "lazy"}
          fetchPriority={eager ? "high" : "auto"}
          className="object-cover transition-transform duration-700 group-hover:scale-105"
          sizes="(max-width: 639px) calc(100vw - 2rem), (max-width: 1279px) calc(50vw - 2rem), 600px"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/10 to-transparent" />
        <div className="relative flex h-full flex-col justify-end p-5 md:p-6">
          <p className="text-[11px] font-medium tracking-[0.14em] text-white/65 uppercase">
            {categoryLabels[locale][album.category]}
          </p>
          <h3 className="mt-2 max-w-full self-start bg-[color:var(--ickoa-ink)]/85 px-2.5 py-1 font-display text-lg font-semibold text-white [overflow-wrap:anywhere] md:text-xl">
            <OwnEntry mine={!!album.mine} />{title}
          </h3>
          <p className="mt-1 flex items-center gap-1 text-xs text-white/70">
            {album.albumDate && <time dateTime={album.albumDate}>{album.albumDate} · </time>}
            {count}{locale === "ko" ? "개" : " items"}
            <ArrowUpRight className="h-3 w-3 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
          </p>
        </div>
      </div>
    </Link>
  );
}

function Lightbox({
  photos,
  index,
  onClose,
  onPrev,
  onNext,
}: {
  photos: GalleryAlbum["photos"];
  index: number;
  onClose: () => void;
  onPrev: () => void;
  onNext: () => void;
}) {
  const photo = photos[index]!;
  const { locale } = useLocale();
  const isKo = locale === "ko";
  const swipe = usePageSwipe(photos.length > 1 ? (step) => {
    if (step === 1) onNext();
    else onPrev();
  } : undefined);
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[100] flex items-center justify-center bg-black/95 p-4"
      {...swipe}
      onClick={onClose}
    >
      <button aria-label={isKo ? "닫기" : "Close"} onClick={onClose} className="absolute right-6 top-6 z-10 text-white/60 hover:text-white">
        <X className="h-6 w-6" />
      </button>
      <button aria-label={isKo ? "이전" : "Previous"} onClick={(e) => { e.stopPropagation(); onPrev(); }} className="absolute left-4 z-10 p-3 text-white/60 hover:text-white md:left-8">
        <ChevronLeft className="h-6 w-6" />
      </button>
      <div className="relative max-h-[85vh] w-full max-w-5xl" onClick={(e) => e.stopPropagation()}>
        <div className="relative aspect-[16/10] max-h-[75vh] w-full overflow-hidden rounded-2xl">
          {isGalleryVideo(photo.src) ? (
            <video key={photo.src} src={photo.src} controls autoPlay playsInline
              aria-label={photo.caption || (isKo ? "동영상" : "Video")} className="h-full w-full object-contain" />
          ) : (
            <Image
              src={photo.src}
              alt={photo.caption}
              fill
              unoptimized={photo.src.startsWith("http") || /^\/(gallery|uploads|history)\//.test(photo.src)}
              className="object-contain"
              sizes="(max-width:1024px) calc(100vw - 2rem), 1024px"
            />
          )}
        </div>
        <p className="mt-4 text-center text-sm text-white/80">{photo.caption}</p>
      </div>
      <button aria-label={isKo ? "다음" : "Next"} onClick={(e) => { e.stopPropagation(); onNext(); }} className="absolute right-4 z-10 p-3 text-white/60 hover:text-white md:right-8">
        <ChevronRight className="h-6 w-6" />
      </button>
    </motion.div>
  );
}

export function PhotoAlbumSection({ albums = defaultAlbums }: { albums?: GalleryAlbum[] }) {
  const { locale, t } = useLocale();
  const [lightboxAlbum, setLightboxAlbum] = useState<GalleryAlbum | null>(null);
  const [lightboxIdx, setLightboxIdx] = useState(0);

  return (
    <SectionShell id="gallery">
      <SectionHeader
        title={t.gallery.title}
        subtitle={t.gallery.subtitle}
        label="Gallery"
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3 md:grid-rows-2 md:gap-4">
        {albums.map((album, i) => (
          <FadeIn key={album.id} delay={i * 0.08}>
            <AlbumTile album={album} locale={locale} span={bentoSpans[i] ?? ""} />
          </FadeIn>
        ))}
      </div>

      <FadeIn className="mt-10">
        <p className="mb-4 font-display text-sm font-semibold text-foreground">
          Recent moments
        </p>
        <div className="flex gap-3 overflow-x-auto snap-x-mandatory pb-2">
          {albums.flatMap((a) => a.photos.slice(0, 2)).map((photo, i) => (
            <button
              key={`${photo.id}-${i}`}
              onClick={() => {
                const album = albums.find((a) => a.photos.some((p) => p.id === photo.id));
                if (album) {
                  setLightboxAlbum(album);
                  setLightboxIdx(album.photos.findIndex((p) => p.id === photo.id));
                }
              }}
              className="snap-start shrink-0 overflow-hidden border border-border transition-[opacity] hover:opacity-90"
            >
              <div className="relative h-44 w-36 md:h-48 md:w-40">
                <GalleryThumbnail src={photo.src} alt={photo.caption} fill className="object-cover" sizes="160px" />
              </div>
            </button>
          ))}
        </div>
      </FadeIn>

      <div className="mt-10">
        <Link href="/gallery" className="group inline-flex items-center gap-2 text-sm font-medium text-brand">
          {t.gallery.viewAll}
          <ArrowUpRight className="h-4 w-4 transition-transform group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
        </Link>
      </div>

      <AnimatePresence>
        {lightboxAlbum && (
          <Lightbox
            photos={lightboxAlbum.photos}
            index={lightboxIdx}
            onClose={() => setLightboxAlbum(null)}
            onPrev={() => setLightboxIdx((i) => (i - 1 + lightboxAlbum.photos.length) % lightboxAlbum.photos.length)}
            onNext={() => setLightboxIdx((i) => (i + 1) % lightboxAlbum.photos.length)}
          />
        )}
      </AnimatePresence>
    </SectionShell>
  );
}

export function GalleryPageClient({ albums }: { albums: GalleryAlbumPreview[] }) {
  const { locale } = useLocale();
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [query, setQuery] = useState("");
  const rawCategory = searchParams.get("category");
  const activeCategory =
    rawCategory && (GALLERY_CATEGORIES as readonly string[]).includes(rawCategory)
      ? rawCategory
      : null;

  const filtered = albums.filter((album) =>
    (!activeCategory || album.category === activeCategory) &&
    matchesQuery(query, album.title, album.titleEn, album.description, album.descriptionEn, album.albumDate, categoryLabels[locale][album.category]),
  );

  function setActiveCategory(cat: string | null) {
    const params = new URLSearchParams(searchParams.toString());
    if (cat) params.set("category", cat);
    else params.delete("category");
    const query = params.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
  }

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 md:px-8">
      <div className="mb-5 flex flex-wrap items-center gap-x-1 gap-y-2 border-b border-border py-4">
        <button
          type="button"
          onClick={() => setActiveCategory(null)}
          className={cn(
            "px-3 py-1.5 text-sm transition-colors",
            !activeCategory
              ? "border-b-2 border-brand font-medium text-brand"
              : "text-muted-foreground hover:text-foreground",
          )}
        >
          {locale === "ko" ? "전체" : "All"}
        </button>
        {GALLERY_CATEGORIES.map((cat) => (
          <button
            type="button"
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={cn(
              "px-3 py-1.5 text-sm transition-colors",
              activeCategory === cat
                ? "border-b-2 border-brand font-medium text-brand"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {categoryLabels[locale][cat]}
          </button>
        ))}
        <div className="ml-auto w-full md:w-80">
          <ListSearchInput query={query} onQueryChange={setQuery}
            placeholder={locale === "ko" ? "앨범 제목, 설명, 분류, 날짜 검색" : "Search albums by title, description, category or date"} />
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        {filtered.map((album, i) => (
          <AlbumTile key={album.id} album={album} locale={locale} eager={i < 2} />
        ))}
        {filtered.length === 0 && (
          <p className="col-span-full py-12 text-center text-sm text-muted-foreground">
            {query.trim()
              ? (locale === "ko" ? "검색 결과가 없습니다." : "No results found.")
              : (locale === "ko" ? "이 카테고리에 등록된 앨범이 없습니다." : "No albums in this category.")}
          </p>
        )}
      </div>
    </div>
  );
}

export { Lightbox };
