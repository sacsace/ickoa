import { notFound } from "next/navigation";
import Image from "next/image";
import { ExternalLink } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { RichHtmlBody } from "@/components/ui/rich-html-body";
import { ShareBar } from "@/components/ui/share-bar";
import { NewsActions } from "@/components/admin/news-actions";
import { auth } from "@/lib/auth";
import { getContentActor, isSiteSuperuser } from "@/lib/site-permissions";
import { prisma } from "@/lib/prisma";
import { newsSourceUrl } from "@/lib/news-source";
import { newsTypeOf } from "@/lib/news-type";
import { formatNoticeDate, noticeDateInput } from "@/lib/notice-date";
import { firstImageSrcFromHtml, plainTextFromHtml } from "@/lib/sanitize-html";
import { createMetadata, truncateDescription } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const news = await prisma.news.findUnique({ where: { id, published: true } });
  if (!news) {
    return createMetadata({ title: "뉴스", path: "/news" });
  }
  return createMetadata({
    title: news.title,
    description: truncateDescription(plainTextFromHtml(news.content)),
    path: `/news/${id}`,
    image: news.image,
  });
}

export default async function NewsDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const news = await prisma.news.findUnique({ where: { id, published: true } });
  if (!news) notFound();

  const inlineImage = firstImageSrcFromHtml(news.content);
  const downloadSrc = inlineImage || news.image;
  const type = newsTypeOf(news);
  const isNotice = type === "notice";
  const source = newsSourceUrl(news.sourceUrl);
  const manageAll = isSiteSuperuser(getContentActor(await auth()));

  return (
    <>
      <PageHeader
        title={news.title}
        backHref={isNotice ? "/news?type=notice" : "/news"}
        backLabel={isNotice ? "공지사항 목록" : "뉴스 목록"}
      />
      <article className="mx-auto max-w-[1356px] px-4 py-8 md:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-muted px-3 py-1 text-xs text-muted-foreground">
              {isNotice ? "공지사항" : news.category}
            </span>
            <span className="text-xs text-muted-foreground">{news.region}</span>
            <time dateTime={noticeDateInput(news.createdAt)} className="text-xs tabular-nums text-muted-foreground">
              {formatNoticeDate(news.createdAt)}
            </time>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            {manageAll && <NewsActions id={news.id} title={news.title} type={type} />}
            <ShareBar title={news.title} path={`/news/${news.id}`} imageSrc={downloadSrc} />
          </div>
        </div>
        {news.image && news.image !== inlineImage && (
          <div className="relative mb-8 aspect-[16/9] overflow-hidden rounded-2xl">
            <Image src={news.image} alt={news.title} fill className="object-cover" />
          </div>
        )}
        {news.content && (
          <RichHtmlBody
            content={news.content}
            className="prose prose-neutral max-w-none dark:prose-invert"
          />
        )}
        {source && (
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-5">
            <span className="min-w-0 break-all text-sm text-muted-foreground">
              출처 · {new URL(source).hostname.replace(/^www\./, "")}
            </span>
            <a
              href={source}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-[3px] bg-brand px-4 py-3 text-sm font-semibold text-white hover:bg-brand-dark"
            >
              기사 원문 보기 <ExternalLink size={16} aria-hidden="true" />
            </a>
          </div>
        )}
      </article>
    </>
  );
}
