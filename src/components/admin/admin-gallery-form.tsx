"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminBackLink } from "@/components/admin/admin-board-ui";
import { GalleryImagePicker } from "@/components/admin/gallery-image-picker";
import { Button } from "@/components/ui/button";
import { createGalleryAlbum } from "@/actions/admin";
import { appendGalleryMedia } from "@/lib/send-gallery-media";

type CategoryOption = { id: string; name: string; slug: string };

export function AdminGalleryForm({ categories, today }: { categories: CategoryOption[]; today: string }) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({
    title: "",
    titleEn: "",
    albumDate: today,
    slug: "",
    category: categories[0]?.slug ?? "ickoa",
    coverUrl: "",
  });
  const [photos, setPhotos] = useState<File[]>([]);
  const [progress, setProgress] = useState("");

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (categories.length === 0) {
      setError("갤러리 카테고리를 먼저 등록해 주세요.");
      return;
    }
    const fd = new FormData();
    Object.entries(form).forEach(([k, v]) => fd.set(k, v));
    if (!photos.length && !form.coverUrl.trim()) {
      setError("사진이나 동영상을 추가하거나 표지 URL을 입력해 주세요.");
      return;
    }
    startTransition(async () => {
      try {
        await appendGalleryMedia(fd, photos, setProgress);
        setProgress("등록 중…");
        const album = await createGalleryAlbum(fd);
        router.push(`/admin/gallery/${album.id}`);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "등록 실패");
      } finally {
        setProgress("");
      }
    });
  }

  return (
    <>
      <AdminPageHeader title="앨범 등록" />
      <AdminBackLink href="/admin/gallery" />
      <form onSubmit={handleCreate} className="space-y-4 border border-border p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">앨범 제목 (한국어) *</label>
            <input
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="h-11 w-full border border-border bg-background px-4 text-sm"
              required
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">Album title (English)</label>
            <input
              value={form.titleEn}
              onChange={(e) => setForm({ ...form, titleEn: e.target.value })}
              className="h-11 w-full border border-border bg-background px-4 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">
              슬러그 (영문·숫자·하이픈만, 비우면 제목에서 자동 생성)
            </label>
            <input
              value={form.slug}
              onChange={(e) => setForm({ ...form, slug: e.target.value })}
              placeholder="new-year-2025"
              className="h-11 w-full border border-border bg-background px-4 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">카테고리</label>
            {categories.length > 0 ? (
              <select
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="h-11 w-full border border-border bg-background px-3 text-sm"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.slug}>
                    {c.name}
                  </option>
                ))}
              </select>
            ) : (
              <Link
                href="/admin/gallery/categories/new"
                className="block text-sm text-brand hover:underline"
              >
                카테고리 먼저 등록하기
              </Link>
            )}
          </div>
          <div>
            <label htmlFor="album-date" className="mb-1 block text-xs text-muted-foreground">앨범 날짜 *</label>
            <input id="album-date" type="date" required max="9999-12-31"
              value={form.albumDate}
              onChange={(e) => setForm({ ...form, albumDate: e.target.value })}
              className="h-11 w-full border border-border bg-background px-3 text-sm"
            />
          </div>
        </div>
        <div>
          <p className="mb-1 text-xs text-muted-foreground">앨범 사진·동영상 *</p>
          <GalleryImagePicker
            files={photos}
            firstAsCover
            disabled={isPending}
            onChange={setPhotos}
            onError={setError}
          />
          {!photos.length && (
            <input
              value={form.coverUrl}
              onChange={(e) => setForm({ ...form, coverUrl: e.target.value })}
              placeholder="또는 표지 URL"
              className="mt-2 h-11 w-full border border-border bg-background px-4 text-sm"
            />
          )}
        </div>
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" size="sm" disabled={isPending || categories.length === 0}>
            {isPending ? progress || "등록 중…" : "등록"}
          </Button>
          <Link href="/admin/gallery">
            <Button type="button" size="sm" variant="outline">
              취소
            </Button>
          </Link>
        </div>
      </form>
    </>
  );
}
