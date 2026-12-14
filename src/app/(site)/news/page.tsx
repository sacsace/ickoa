import Link from "next/link";
import Image from "next/image";
import { PageHeader } from "@/components/ui/page-header";
import { getNews, getNoticeHeadlines } from "@/lib/data";
import { createMetadata } from "@/lib/seo";

type NewsPageProps = { searchParams: Promise<{ type?: string }> };

export async function generateMetadata({ searchParams }: NewsPageProps) {
  const { type } = await searchParams;
  if (type === "notice") {
    return createMetadata({
      title: "공지사항",
      description: "재인도 첸나이 한인회의 공지사항과 안내를 확인하세요.",
      path: "/news?type=notice",
    });
  }
  return createMetadata({
    title: "뉴스",
    description: "첸나이·남인도 경제, 산업, 정책, 비자 등 한인 교민을 위한 뉴스",
    path: type === "news" ? "/news?type=news" : "/news",
  });
}

export const dynamic = "force-dynamic";

const noticeColumns = "md:grid md:grid-cols-[5rem_minmax(0,1fr)_9rem_9rem] md:items-center md:gap-x-4";
const noticeDate = new Intl.DateTimeFormat("ko-KR", {
  timeZone: "Asia/Kolkata",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

async function NoticeList() {
  const notices = await getNoticeHeadlines();

  return (
    <>
      <PageHeader title="공지사항" />
      <div className="mx-auto max-w-[1356px] px-4 py-8 md:px-6">
        <p className="mb-3 text-sm text-muted-foreground">
          총 <strong className="font-semibold text-foreground">{notices.length}</strong>건
        </p>
        <div className="border-t-2 border-brand">
          <div
            aria-hidden="true"
            className={`hidden border-b border-border bg-muted/60 py-3 text-center text-[13px] font-medium ${noticeColumns}`}
          >
            <span>번호</span>
            <span className="text-left">제목</span>
            <span>지역</span>
            <span>등록일</span>
          </div>
          {notices.length === 0 ? (
            <p className="border-b border-border py-12 text-center text-sm text-muted-foreground">
              등록된 공지사항이 없습니다.
            </p>
          ) : (
            <ol aria-label="공지사항 목록" className="divide-y divide-border border-b border-border">
              {notices.map((notice, index) => (
                <li key={notice.id}>
                  <Link
                    href={`/news/${notice.id}`}
                    className={`group flex scroll-mt-44 flex-wrap items-center gap-x-3 gap-y-1.5 px-1 py-4 text-xs text-muted-foreground hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand md:px-0 md:text-center md:text-[13px] ${noticeColumns}`}
                  >
                    <span aria-hidden="true" className="hidden tabular-nums md:block">
                      {notices.length - index}
                    </span>
                    <span className="w-full min-w-0 text-left text-[15px] font-medium leading-relaxed text-foreground [overflow-wrap:anywhere] group-hover:text-brand group-hover:underline">
                      {notice.title}
                    </span>
                    <span className="min-w-0 break-words">{notice.region}</span>
                    <time dateTime={notice.createdAt.toISOString()} className="whitespace-nowrap tabular-nums">
                      {noticeDate.format(notice.createdAt)}
                    </time>
                  </Link>
                </li>
              ))}
            </ol>
          )}
        </div>
      </div>
    </>
  );
}

export default async function NewsPage({ searchParams }: NewsPageProps) {
  const { type } = await searchParams;
  if (type === "notice") return <NoticeList />;
  const news = await getNews(undefined, "news");

  return (
    <>
      <PageHeader title="뉴스" subtitle="경제 · 산업 · 정책 · 비자 정보" />
      <div className="mx-auto max-w-7xl px-4 py-12 md:px-6 lg:px-8">
        {news.length === 0 && (
          <p className="text-center text-sm text-muted-foreground">
            등록된 뉴스가 없습니다.
          </p>
        )}
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {news.map((item) => (
            <Link
              key={item.id}
              href={`/news/${item.id}`}
              className="hover-lift group overflow-hidden rounded-2xl border border-border bg-card md:rounded-3xl"
            >
              {item.image && (
                <div className="relative aspect-[16/10] overflow-hidden">
                  <Image
                    src={item.image}
                    alt={item.title}
                    fill
                    className="object-cover transition-transform group-hover:scale-105"
                    sizes="(max-width: 768px) 100vw, 33vw"
                  />
                </div>
              )}
              <div className="p-5">
                <div className="mb-2 flex gap-2">
                  <span className="rounded-lg bg-muted px-2 py-0.5 text-xs text-muted-foreground">
                    {item.category}
                  </span>
                  <span className="text-xs text-muted-foreground">{item.region}</span>
                </div>
                <h2 className="font-bold text-foreground group-hover:opacity-70">
                  {item.title}
                </h2>
                <p className="mt-2 text-xs text-muted-foreground">
                  {item.createdAt.toLocaleDateString("ko-KR", { timeZone: "Asia/Kolkata" })}
                </p>
              </div>
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
