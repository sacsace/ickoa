"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileUp } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import type { MagazineIssue } from "@prisma/client";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminBackLink } from "@/components/admin/admin-board-ui";
import { AdminFileUpload } from "@/components/admin/admin-file-upload";
import { Button } from "@/components/ui/button";
import { createMagazineIssue, updateMagazineIssue } from "@/actions/admin";
import { magazineCoverImage, magazineMeta } from "@/data/dynamic-korean";
import { sendMagazinePdf } from "@/lib/send-magazine-pdf";
import { magazineCoverError } from "@/lib/magazine-size";

export function AdminMagazineForm({ initial }: { initial?: MagazineIssue }) {
  const router = useRouter();
  const backHref = initial ? `/admin/magazine/${initial.id}` : "/admin/magazine";
  const originalCover = magazineCoverImage(initial?.coverImage ?? "");
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [form, setForm] = useState({
    volume: initial?.volume.toString() ?? "",
    publishedAt: initial?.publishedAt ?? "",
    title: initial?.title ?? magazineMeta.nameKo,
    subtitle: initial?.subtitle ?? "재인도 첸나이 한인회보",
    editorNote: initial?.editorNote ?? "",
    coverUrl: originalCover,
  });
  const pdfInput = useRef<HTMLInputElement>(null);
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [coverFile, setCoverFile] = useState<File | null>(null);

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!initial && !pdfFile) {
      setError("PDF 파일을 선택해 주세요.");
      return;
    }
    const fd = new FormData();
    fd.set("volume", form.volume);
    fd.set("publishedAt", form.publishedAt);
    fd.set("title", form.title);
    fd.set("subtitle", form.subtitle);
    if (!initial || form.editorNote !== (initial.editorNote ?? "")) fd.set("editorNote", form.editorNote);
    if (form.coverUrl !== originalCover) fd.set("coverUrl", form.coverUrl);
    if (coverFile) {
      const message = magazineCoverError(coverFile);
      if (message) return setError(message);
      fd.set("cover", coverFile);
    }

    startTransition(async () => {
      try {
        if (pdfFile) {
          const message = await sendMagazinePdf(pdfFile, fd, setProgress);
          if (message) return setError(message);
        }
        const issue = initial ? await updateMagazineIssue(initial.id, fd) : await createMagazineIssue(fd);
        if ("error" in issue) {
          setError(issue.error);
          return;
        }
        router.replace(`/admin/magazine/${issue.id}`);
        router.refresh();
      } catch {
        setError("저장하지 못했습니다. 잠시 후 다시 시도해 주세요.");
      } finally {
        setProgress(null);
      }
    });
  }

  return (
    <>
      <AdminPageHeader
        title={initial ? `Vol.${initial.volume} 한인회보 수정` : "한인회보 등록"}
        subtitle={initial ? "새 파일을 선택하지 않으면 기존 파일을 유지합니다." : "회보 파일과 표지 이미지를 등록합니다"}
      />
      <AdminBackLink href="/admin/magazine" />
      <form onSubmit={handleSave} className="border border-border p-4">
        <fieldset disabled={isPending} className="min-w-0 space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="magazine-volume" className="mb-1 block text-xs text-muted-foreground">호수 *</label>
              <input id="magazine-volume" type="number" min={1} value={form.volume} onChange={(e) => setForm({ ...form, volume: e.target.value })} className="h-11 w-full border border-border bg-background px-4 text-sm" required />
            </div>
            <div>
              <label htmlFor="magazine-publishedAt" className="mb-1 block text-xs text-muted-foreground">발행월 (YYYY-MM) *</label>
              <input id="magazine-publishedAt" value={form.publishedAt} onChange={(e) => setForm({ ...form, publishedAt: e.target.value })} placeholder="2025-07" pattern="[0-9]{4}-(0[1-9]|1[0-2])" className="h-11 w-full border border-border bg-background px-4 text-sm" required />
            </div>
          </div>
          <div>
            <label htmlFor="magazine-title" className="mb-1 block text-xs text-muted-foreground">제목</label>
            <input id="magazine-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="h-11 w-full border border-border bg-background px-4 text-sm" />
          </div>
          <div>
            <label htmlFor="magazine-subtitle" className="mb-1 block text-xs text-muted-foreground">부제</label>
            <input id="magazine-subtitle" value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} className="h-11 w-full border border-border bg-background px-4 text-sm" />
          </div>
          <div>
            <label htmlFor="magazine-editorNote" className="mb-1 block text-xs text-muted-foreground">편집자 노트 (선택)</label>
            <textarea id="magazine-editorNote" value={form.editorNote} onChange={(e) => setForm({ ...form, editorNote: e.target.value })} rows={3} className="w-full border border-border bg-background px-4 py-3 text-sm" />
          </div>
          <div>
            <p className="mb-1 text-xs text-muted-foreground">
              {initial ? "PDF 파일 교체 (선택)" : "PDF 파일 *"}
              {initial && <a href={initial.pdfUrl} target="_blank" rel="noopener noreferrer" className="ml-3 text-brand underline">현재 PDF 보기</a>}
            </p>
            <div className="flex items-center gap-3">
              <input
                id="magazine-pdf"
                ref={pdfInput}
                type="file"
                accept="application/pdf,.pdf"
                disabled={isPending}
                hidden
                onChange={(e) => {
                  setPdfFile(e.target.files?.[0] ?? null);
                  setError(null);
                }}
              />
              <Button
                type="button"
                className="shrink-0"
                disabled={isPending}
                onClick={() => pdfInput.current?.click()}
                aria-describedby="magazine-pdf-name magazine-pdf-hint"
              >
                <FileUp className="h-4 w-4" aria-hidden />
                PDF 파일 선택
              </Button>
              <span id="magazine-pdf-name" aria-live="polite" className="min-w-0 break-all text-sm">
                {pdfFile?.name ?? (initial ? "기존 PDF 유지" : "선택한 파일 없음")}
              </span>
              {pdfFile && (
                <button type="button" className="shrink-0 text-xs text-brand underline" onClick={() => {
                  setPdfFile(null);
                  setError(null);
                  if (pdfInput.current) pdfInput.current.value = "";
                }}>선택 취소</button>
              )}
            </div>
            <p id="magazine-pdf-hint" className="mt-1 text-xs text-muted-foreground">최대 200MB · PDF 형식</p>
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">표지 이미지 (선택)</label>
            <p className="mb-2 text-xs text-muted-foreground">
              비워 두면 사이트에서 PDF 첫 페이지를 메인 이미지로 보여 줍니다.
            </p>
            <AdminFileUpload
              name="cover"
              accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp"
              disabled={isPending}
              hint="권장 600×800px (3:4) · JPEG/PNG/WebP · 최대 25MB"
              onFileChange={(file) => {
                setCoverFile(file);
                setError(null);
              }}
            />
            <input value={form.coverUrl} disabled={!!coverFile || isPending} onChange={(e) => setForm({ ...form, coverUrl: e.target.value })} aria-label="표지 이미지 URL" placeholder="또는 표지 이미지 URL" className="mt-2 h-11 w-full border border-border bg-background px-4 text-sm disabled:opacity-50" />
            {originalCover && !coverFile && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => setForm({ ...form, coverUrl: form.coverUrl ? "" : originalCover })}
                className="mt-2 text-xs text-brand underline"
              >
                {form.coverUrl ? "기존 표지 대신 PDF 첫 페이지 사용" : "기존 표지 복원"}
              </button>
            )}
          </div>
        </fieldset>
        {error && <p role="alert" className="mt-4 text-sm text-red-600">{error}</p>}
        <div className="mt-4 flex gap-2">
          <Button type="submit" disabled={isPending}>
            {progress !== null && progress < 100 ? `PDF 전송 중 ${progress}%`
              : isPending ? "저장 중…" : initial ? "수정 저장" : "등록"}
          </Button>
          <Link href={backHref} className="inline-flex h-9 items-center rounded-[3px] border border-border px-3 text-sm hover:bg-muted">취소</Link>
        </div>
      </form>
    </>
  );
}
