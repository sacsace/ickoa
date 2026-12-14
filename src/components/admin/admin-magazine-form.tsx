"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { FileUp } from "lucide-react";
import { useRef, useState, useTransition } from "react";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminBackLink } from "@/components/admin/admin-board-ui";
import { AdminFileUpload } from "@/components/admin/admin-file-upload";
import { Button } from "@/components/ui/button";
import { createMagazineIssue } from "@/actions/admin";
import { sendMagazinePdf } from "@/lib/send-magazine-pdf";
import { MAX_COVER_BYTES } from "@/lib/magazine-size";
import { magazineMeta } from "@/data/dynamic-korean";

export function AdminMagazineForm() {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [form, setForm] = useState({
    volume: "",
    publishedAt: "",
    title: magazineMeta.nameKo,
    subtitle: "재인도 첸나이 한인회보",
    editorNote: "",
    coverUrl: "",
  });
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const pdfInput = useRef<HTMLInputElement>(null);

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!pdfFile) {
      setError("PDF 파일을 선택해 주세요.");
      return;
    }
    const fd = new FormData();
    fd.set("volume", form.volume);
    fd.set("publishedAt", form.publishedAt);
    fd.set("title", form.title);
    fd.set("subtitle", form.subtitle);
    fd.set("editorNote", form.editorNote);
    fd.set("coverUrl", form.coverUrl);
    const coverInput = document.querySelector<HTMLInputElement>('input[name="cover"]');
    const cover = coverInput?.files?.[0];
    if (cover && cover.size > MAX_COVER_BYTES) {
      setError("표지 이미지는 최대 25MB까지 등록할 수 있습니다.");
      return;
    }
    if (cover) fd.set("cover", cover);

    startTransition(async () => {
      try {
        const message = await sendMagazinePdf(pdfFile, fd, setProgress);
        if (message) return setError(message);
        const issue = await createMagazineIssue(fd);
        router.push(`/admin/magazine/${issue.id}`);
        router.refresh();
      } catch {
        setError("회보를 등록하지 못했습니다. 호수와 파일을 확인하고 다시 시도해 주세요.");
      } finally {
        setProgress(null);
      }
    });
  }

  return (
    <>
      <AdminPageHeader title="한인회보 등록" subtitle="PDF와 표지를 업로드합니다" />
      <AdminBackLink href="/admin/magazine" />
      <form onSubmit={handleCreate} className="space-y-4 border border-border p-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">호수 *</label>
            <input type="number" min={1} value={form.volume} onChange={(e) => setForm({ ...form, volume: e.target.value })} className="h-11 w-full border border-border bg-background px-4 text-sm" required />
          </div>
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">발행월 (YYYY-MM) *</label>
            <input value={form.publishedAt} onChange={(e) => setForm({ ...form, publishedAt: e.target.value })} placeholder="2025-07" pattern="\d{4}-\d{2}" className="h-11 w-full border border-border bg-background px-4 text-sm" required />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">제목</label>
          <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} className="h-11 w-full border border-border bg-background px-4 text-sm" />
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">부제</label>
          <input value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} className="h-11 w-full border border-border bg-background px-4 text-sm" />
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">편집자 노트 (선택)</label>
          <textarea value={form.editorNote} onChange={(e) => setForm({ ...form, editorNote: e.target.value })} rows={3} className="w-full border border-border bg-background px-4 py-3 text-sm" />
        </div>
        <div>
          <label htmlFor="magazine-pdf" className="mb-1 block text-xs text-muted-foreground">PDF 파일 *</label>
          <div className="flex items-center gap-3">
            <input
              id="magazine-pdf"
              ref={pdfInput}
              type="file"
              accept="application/pdf,.pdf"
              disabled={isPending}
              hidden
              onChange={(e) => setPdfFile(e.target.files?.[0] ?? null)}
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
              {pdfFile?.name ?? "선택한 파일 없음"}
            </span>
          </div>
          <p id="magazine-pdf-hint" className="mt-1 text-xs text-muted-foreground">최대 200MB · PDF 형식</p>
        </div>
        <div>
          <label className="mb-1 block text-xs text-muted-foreground">표지 이미지 (선택)</label>
          <p className="mb-2 text-xs text-muted-foreground">
            비워 두면 사이트에서 PDF 첫 페이지를 메인 이미지로 보여 줍니다.
          </p>
          <AdminFileUpload name="cover" accept="image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp" disabled={isPending} hint="권장 600×800px (3:4) · JPEG/PNG/WebP · 최대 25MB" />
          <input value={form.coverUrl} onChange={(e) => setForm({ ...form, coverUrl: e.target.value })} placeholder="또는 표지 이미지 URL" className="mt-2 h-11 w-full border border-border bg-background px-4 text-sm" />
        </div>
        {error && <p className="text-sm text-red-600">{error}</p>}
        <div className="flex gap-2">
          <Button type="submit" disabled={isPending}>{progress !== null && progress < 100 ? `PDF 전송 중 ${progress}%` : isPending ? "저장 중…" : "등록"}</Button>
          <Link href="/admin/magazine"><Button type="button" size="sm" variant="outline">취소</Button></Link>
        </div>
      </form>
    </>
  );
}
