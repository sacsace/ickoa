"use client";

import Image from "next/image";
import Link from "next/link";
import { ExternalLink, Link2, LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminConfirmDialog } from "@/components/admin/admin-confirm-dialog";
import { AdminBackLink } from "@/components/admin/admin-board-ui";
import { Button } from "@/components/ui/button";
import { ContentEditor } from "@/components/community/content-editor";
import { createNews, importNewsLink, updateNews } from "@/actions/admin";
import { invalidNewsSource, newsSourceUrl } from "@/lib/news-source";
import { HOME_NOTICE_LIMIT, newsSections, newsTypeOf, type NewsType } from "@/lib/news-type";
import { noticeDateInput as indiaDateInput } from "@/lib/notice-date";
import { firstImageSrcFromHtml, plainTextFromHtml } from "@/lib/sanitize-html";

type NewsFormProps = {
  type: NewsType;
  initial?: {
    id: string;
    title: string;
    content: string;
    category: string;
    region: string;
    image: string | null;
    sourceUrl: string | null;
    published: boolean;
    createdAt: Date;
  };
};

type Article = { title: string; content: string; image: string };

export function AdminNewsForm({ type, initial }: NewsFormProps) {
  const { href, label } = newsSections[type];
  const isNotice = type === "notice";
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [linkError, setLinkError] = useState("");
  const [replacement, setReplacement] = useState<Article | null>(null);
  const [lastImport, setLastImport] = useState({ url: "", revision: 0 });
  const [form, setForm] = useState(() => ({
    title: initial?.title ?? "",
    date: indiaDateInput(initial?.createdAt ?? new Date()),
    content: initial?.content ?? "",
    category: initial?.category ?? "경제",
    region: initial?.region ?? "Chennai",
    image: initial?.image ?? "",
    sourceUrl: initial?.sourceUrl ?? "",
  }));
  const source = isNotice ? null : newsSourceUrl(form.sourceUrl);
  const preview = form.image.startsWith("data:image/webp;base64,");

  function hasContent() {
    return plainTextFromHtml(form.content) || firstImageSrcFromHtml(form.content);
  }

  function applyArticle(article: Article) {
    setForm((current) => ({ ...current, ...article }));
    // The rich text editor reads its initial HTML only when mounted.
    setLastImport((previous) => ({ url: source ?? "", revision: previous.revision + 1 }));
    setReplacement(null);
  }

  async function handleImport() {
    if (isNotice || importing || isPending) return;
    setError(null);
    if (!source) return setLinkError(invalidNewsSource);
    setLinkError("");
    setImporting(true);
    try {
      const result = await importNewsLink(source);
      if (!result.ok) return setLinkError(result.error);
      if (form.title.trim() || hasContent() || form.image) setReplacement(result.article);
      else applyArticle(result.article);
    } catch {
      setLinkError("기사 정보를 가져오지 못했습니다. 잠시 후 다시 시도해 주세요.");
    } finally {
      setImporting(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (importing || isPending) return;
    setError(null);
    if (!isNotice && form.sourceUrl.trim() && !source) {
      setLinkError(invalidNewsSource);
      document.getElementById("news-source")?.focus();
      return;
    }
    if (!form.title.trim() || (!source && !hasContent())) {
      setError(source ? "제목을 입력해 주세요." : "제목과 내용을 입력해 주세요.");
      return;
    }
    const date = initial && form.date === indiaDateInput(initial.createdAt) ? undefined : form.date;
    const payload = {
      title: form.title,
      content: form.content,
      ...(isNotice ? { type, noticeDate: date }
        : { category: form.category, sourceUrl: source || "", newsDate: date }),
      region: form.region,
      image: form.image || undefined,
    };
    startTransition(async () => {
      try {
        const saved = initial ? await updateNews(initial.id, payload) : await createNews(payload);
        const listHref = newsSections[newsTypeOf(saved)].href;
        router.push(initial ? listHref : `${listHref}/${saved.id}`);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : "저장에 실패했습니다.");
      }
    });
  }

  return (
    <>
      <AdminPageHeader
        title={`${label} ${initial ? "수정" : "등록"}`}
        subtitle={isNotice
          ? `메인 화면에는 공개된 공지사항이 등록일 기준 최신순으로 ${HOME_NOTICE_LIMIT}건까지 표시됩니다.`
          : "기사 날짜가 최신인 뉴스부터 목록과 홈에 표시됩니다."}
      />
      <AdminBackLink href={href} />

      <form onSubmit={handleSubmit} className="space-y-4 border border-border p-4">
        {!isNotice && (
          <section className="space-y-3 rounded-md border border-border bg-muted/40 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="news-source" className="flex items-center gap-2 text-sm font-semibold">
                <Link2 size={16} aria-hidden="true" /> 기사 원문 링크
              </label>
              {source && (
                <a href={source} target="_blank" rel="noopener noreferrer"
                  className="flex items-center gap-1 text-xs font-medium text-brand hover:underline">
                  원문 확인 <ExternalLink size={13} aria-hidden="true" />
                </a>
              )}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="news-source"
                type="url"
                placeholder="기사 URL을 붙여 넣으세요"
                value={form.sourceUrl}
                disabled={importing || isPending}
                onChange={(e) => {
                  setForm({ ...form, sourceUrl: e.target.value });
                  setLinkError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    void handleImport();
                  }
                }}
                aria-describedby="source-hint"
                className="h-11 min-w-0 border border-border bg-background px-3 text-sm sm:flex-1"
              />
              <Button type="button" size="lg" onClick={handleImport}
                disabled={!form.sourceUrl.trim() || importing || isPending}>
                {importing && <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />}
                {importing ? "가져오는 중…" : "기사 가져오기"}
              </Button>
            </div>
            <p id="source-hint" className="text-xs leading-relaxed text-muted-foreground" aria-live="polite">
              {linkError ? <span className="text-red-600">{linkError}</span>
                : importing ? "기사 정보를 확인하고 있습니다."
                : source === lastImport.url ? "가져온 내용을 확인하고 필요한 부분을 수정한 뒤 저장해 주세요."
                : "기사의 공유 메뉴에서 ‘URL 복사’를 선택하세요. 제목, 요약, 대표 이미지를 가져올 수 있고 등록 후 원문 링크가 표시됩니다."}
            </p>
            {(preview || /\/uploads\/[^/]*-news-[\w-]+\.webp$/.test(form.image)) && (
              <div className="flex items-center gap-3">
                <Image src={form.image} alt="기사 대표 이미지 미리보기" width={112} height={70} unoptimized
                  className="h-[70px] w-28 rounded border border-border bg-background object-contain" />
                <Button type="button" variant="outline" size="sm" disabled={importing || isPending}
                  onClick={() => setForm({ ...form, image: "" })}>대표 이미지 제거</Button>
              </div>
            )}
          </section>
        )}
        <div inert={importing} className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]">
          <div>
            <label htmlFor="news-title" className="mb-1 block text-xs text-muted-foreground">제목 *</label>
            <input
              id="news-title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              className="h-11 w-full border border-border bg-background px-4 text-sm"
              required
            />
          </div>
          <div>
            <label htmlFor={`${type}-date`} className="mb-1 block text-xs text-muted-foreground">
              {isNotice ? "등록일" : "기사 날짜"} (인도 기준) *
            </label>
            <input
              id={`${type}-date`}
              name={`${type}Date`}
              type="date"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              className="h-11 w-full min-w-0 border border-border bg-background px-3 text-sm"
              required
            />
          </div>
        </div>

        <div inert={importing}>
          <label className="mb-1 block text-xs text-muted-foreground">{source ? "기사 요약 및 내용 (선택)" : "내용 *"}</label>
          <ContentEditor
            key={lastImport.revision}
            value={form.content}
            onChange={(content) => setForm((current) => ({ ...current, content }))}
            placeholder={`${label} 내용을 입력하세요`}
            minHeight={320}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          {!isNotice && (
            <div>
              <label htmlFor="news-category" className="mb-1 block text-xs text-muted-foreground">카테고리</label>
              <input
                id="news-category"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
                className="h-11 w-full border border-border bg-background px-4 text-sm"
              />
            </div>
          )}
          <div>
            <label className="mb-1 block text-xs text-muted-foreground">지역</label>
            <input
              value={form.region}
              onChange={(e) => setForm({ ...form, region: e.target.value })}
              className="h-11 w-full border border-border bg-background px-4 text-sm"
            />
          </div>
        </div>

        {(isNotice || !preview) && (
          <div>
            <label htmlFor="news-image" className="mb-1 block text-xs text-muted-foreground">이미지 URL</label>
            <input
              id="news-image"
              value={form.image}
              disabled={importing}
              onChange={(e) => setForm({ ...form, image: e.target.value })}
              className="h-11 w-full border border-border bg-background px-4 text-sm"
              placeholder="https://... 또는 /image/..."
            />
          </div>
        )}

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={isPending || importing}>
            {isPending ? "저장 중..." : initial ? "수정" : "등록"}
          </Button>
          <Link href={href}>
            <Button type="button" size="sm" variant="outline">
              취소
            </Button>
          </Link>
          {initial?.published ? (
            <Link href={`/news/${initial.id}`} target="_blank">
              <Button type="button" size="sm" variant="outline">
                사이트에서 보기
              </Button>
            </Link>
          ) : null}
        </div>
      </form>
      {replacement && (
        <AdminConfirmDialog
          open
          title="가져온 기사로 바꿀까요?"
          description="작성 중인 제목, 내용, 대표 이미지를 새 기사 정보로 바꿉니다. 기사에 없는 항목은 비워집니다."
          confirmLabel="바꾸기"
          onConfirm={() => applyArticle(replacement)}
          onCancel={() => setReplacement(null)}
        />
      )}
    </>
  );
}
