"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminBackLink } from "@/components/admin/admin-board-ui";
import { Button } from "@/components/ui/button";
import { ContentEditor } from "@/components/community/content-editor";
import { createNews, updateNews } from "@/actions/admin";
import { HOME_NOTICE_LIMIT, newsSections, newsTypeOf, type NewsType } from "@/lib/news-type";
import { noticeDateInput } from "@/lib/notice-date";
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
    published: boolean;
    createdAt: Date;
  };
};

export function AdminNewsForm({ type, initial }: NewsFormProps) {
  const { href, label } = newsSections[type];
  const isNotice = type === "notice";
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState(() => ({
    title: initial?.title ?? "",
    noticeDate: isNotice ? noticeDateInput(initial?.createdAt ?? new Date()) : "",
    content: initial?.content ?? "",
    category: initial?.category ?? "경제",
    region: initial?.region ?? "Chennai",
    image: initial?.image ?? "",
  }));

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!form.title.trim() || (!plainTextFromHtml(form.content) && !firstImageSrcFromHtml(form.content))) {
      setError("제목과 내용을 입력해 주세요.");
      return;
    }
    const dateChanged = isNotice && (!initial || form.noticeDate !== noticeDateInput(initial.createdAt));
    const payload = {
      title: form.title,
      content: form.content,
      ...(isNotice ? { type, noticeDate: dateChanged ? form.noticeDate : undefined } : { category: form.category }),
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
          : initial ? "뉴스 내용을 수정합니다" : "새 뉴스 글을 작성합니다"}
      />
      <AdminBackLink href={href} />

      <form onSubmit={handleSubmit} className="space-y-4 border border-border p-4">
        <div className={isNotice ? "grid gap-4 sm:grid-cols-[minmax(0,1fr)_12rem]" : undefined}>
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
          {isNotice && (
            <div>
              <label htmlFor="notice-date" className="mb-1 block text-xs text-muted-foreground">
                등록일 (인도 기준) *
              </label>
              <input
                id="notice-date"
                name="noticeDate"
                type="date"
                value={form.noticeDate}
                onChange={(e) => setForm({ ...form, noticeDate: e.target.value })}
                className="h-11 w-full min-w-0 border border-border bg-background px-3 text-sm"
                required
              />
            </div>
          )}
        </div>

        <div>
          <label className="mb-1 block text-xs text-muted-foreground">내용 *</label>
          <ContentEditor
            value={form.content}
            onChange={(content) => setForm({ ...form, content })}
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

        <div>
          <label className="mb-1 block text-xs text-muted-foreground">이미지 URL</label>
          <input
            value={form.image}
            onChange={(e) => setForm({ ...form, image: e.target.value })}
            className="h-11 w-full border border-border bg-background px-4 text-sm"
            placeholder="https://... 또는 /image/..."
          />
        </div>

        {error && <p className="text-sm text-red-600">{error}</p>}

        <div className="flex flex-wrap gap-2">
          <Button type="submit" size="sm" disabled={isPending}>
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
    </>
  );
}
