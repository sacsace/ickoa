import { prisma } from "@/lib/prisma";
import { cache } from "react";
import {
  galleryAlbums as staticAlbums,
  type GalleryAlbum,
  type GalleryAlbumPreview,
  type GalleryPhoto,
} from "@/data/gallery";
import {
  galleryAlbumPathId,
  isSafeGallerySlug,
  slugifyGallery,
} from "@/lib/gallery-slug";

export { galleryAlbumPathId, isSafeGallerySlug, slugifyGallery } from "@/lib/gallery-slug";

const newestAlbums = [{ albumDate: "desc" }, { createdAt: "desc" }, { id: "desc" }] as const;

function decodeSlugParam(raw: string) {
  let value = raw;
  try {
    value = decodeURIComponent(raw);
  } catch {
    /* keep raw */
  }
  return value.normalize("NFC");
}

function albumFields(album: {
  id: string;
  albumDate: Date;
  slug: string;
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
  cover: string;
  category: string;
  photos: { src: string }[];
}) {
  return {
    id: galleryAlbumPathId(album),
    albumDate: album.albumDate.toISOString().slice(0, 10),
    title: album.title,
    titleEn: album.titleEn,
    description: album.description,
    descriptionEn: album.descriptionEn,
    // Prefer explicit cover; fall back to first photo so empty/broken covers don't blank the tile.
    cover: album.cover?.trim() || album.photos[0]?.src || "/image/hero-community.jpg",
    category: album.category as GalleryAlbum["category"],
  };
}

// Use bundled samples only on an empty database, never when albums are hidden.
async function isGalleryEmpty() {
  return !(await prisma.galleryAlbum.findFirst({ select: { id: true } }));
}

/** Keep photo metadata out of the listing and the homepage, including the client payload. */
export async function getGalleryAlbums(limit?: number, viewerId?: string): Promise<GalleryAlbumPreview[]> {
  try {
    const albums = await prisma.galleryAlbum.findMany({
      where: { published: true },
      orderBy: [...newestAlbums],
      take: limit,
      select: {
        id: true, slug: true, albumDate: true, title: true, titleEn: true, createdById: true,
        description: true, descriptionEn: true, category: true, cover: true,
        _count: { select: { photos: true } },
        photos: {
          orderBy: { order: "asc" },
          take: 1,
          select: { src: true },
        },
      },
    });
    if (albums.length === 0 && await isGalleryEmpty()) {
      return staticAlbums.slice(0, limit).map(({ photos, ...album }) => ({ ...album, photoCount: photos.length }));
    }
    return albums.map((album) => ({
      ...albumFields(album), photoCount: album._count.photos,
      mine: !!viewerId && viewerId === album.createdById,
    }));
  } catch {
    return [];
  }
}

export function getGalleryAlbumPreviews(limit = 5) {
  return getGalleryAlbums(limit);
}

// Share a single query between metadata and the page within this request.
export const getGalleryAlbumBySlug = cache(async (slug: string): Promise<GalleryAlbum | null> => {
  const decoded = decodeSlugParam(slug);
  const variants = Array.from(
    new Set([slug, decoded, decoded.normalize("NFD"), decoded.replace(/\s+/g, " ").trim()]),
  );

  try {
    const album = await prisma.galleryAlbum.findFirst({
      where: {
        published: true,
        OR: [
          ...variants.map((s) => ({ slug: s })),
          ...variants.map((s) => ({ id: s })),
        ],
      },
      include: {
        photos: {
          orderBy: { order: "asc" },
          select: { id: true, src: true, caption: true, date: true },
        },
      },
    });
    if (album) return {
      ...albumFields(album),
      photos: album.photos.map((p): GalleryPhoto => ({ ...p, date: p.date ?? undefined })),
    };
    const sample = staticAlbums.find((a) => variants.includes(a.id));
    return sample && await isGalleryEmpty() ? sample : null;
  } catch {
    return null;
  }
});

export async function getAllGalleryAlbumsAdmin() {
  return prisma.galleryAlbum.findMany({
    include: { _count: { select: { photos: true } } },
    orderBy: [...newestAlbums],
  });
}

/** 한글/공백 등 불안전 슬러그를 ASCII로 교체 (기존 운영 앨범 복구) */
export async function ensureSafeGallerySlug(albumId: string) {
  const album = await prisma.galleryAlbum.findUnique({ where: { id: albumId } });
  if (!album) return null;
  if (isSafeGallerySlug(album.slug)) return album;

  const base = slugifyGallery(album.titleEn || album.title || album.slug);
  let candidate = base;
  let n = 2;
  for (;;) {
    const clash = await prisma.galleryAlbum.findFirst({
      where: { slug: candidate, NOT: { id: albumId } },
      select: { id: true },
    });
    if (!clash) break;
    candidate = `${base}-${n++}`;
  }

  return prisma.galleryAlbum.update({
    where: { id: albumId },
    data: { slug: candidate },
  });
}
