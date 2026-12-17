import Link from "next/link";
import { PageHeader } from "@/components/ui/page-header";
import { getNewsList } from "@/lib/data";
import { auth } from "@/lib/auth";
import { getContentActor } from "@/lib/site-permissions";
import { OwnEntry } from "@/components/ui/own-entry";
import { ListSearch } from "@/components/ui/list-search";
import { listQuery, type ListParams } from "@/lib/list-search";
import { formatNoticeDate, noticeDateInput } from "@/lib/notice-date";
import { createMetadata } from "@/lib/seo";

type NewsPageProps = { searchParams: Promise<ListParams & { type?: string }> };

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

export default async function NewsPage({ searchParams }: NewsPageProps) {
  const params = await searchParams;
  const { type } = params;
  const query = listQuery(params);
  const isNotice = type === "notice";
  const title = isNotice ? "공지사항" : "뉴스";
  const items = await getNewsList(isNotice ? "notice" : "news", query);
  const viewer = getContentActor(await auth());
  const columns = isNotice
    ? "md:grid-cols-[5rem_minmax(0,1fr)_9rem_9rem]"
    : "md:grid-cols-[4rem_6rem_minmax(0,1fr)_7rem_8rem]";
  const layout = `md:grid md:items-center md:gap-x-4 ${columns}`;

  return (
    <>
      <PageHeader title={title} subtitle={isNotice ? undefined : "경제 · 산업 · 정책 · 비자 정보"} />
      <div className="mx-auto max-w-[1356px] px-4 py-8 md:px-6">
        <ListSearch
          query={query}
          count={items.length}
          placeholder={isNotice ? "공지사항 제목, 내용, 지역 검색" : "뉴스 제목, 내용, 분류, 지역 검색"}
          filters={type === "notice" || type === "news" ? { type } : {}}
        />
        <div className="border-t-2 border-brand">
          <div
            aria-hidden="true"
            className={`hidden border-b border-border bg-muted/60 py-3 text-center text-[13px] font-medium ${layout}`}
          >
            <span>번호</span>
            {!isNotice && <span>분류</span>}
            <span className="text-left">제목</span>
            <span>지역</span>
            <span>{isNotice ? "등록일" : "기사 날짜 ↓"}</span>
          </div>
          {items.length === 0 ? (
            <p className="border-b border-border py-12 text-center text-sm text-muted-foreground">
              {query ? "검색 결과가 없습니다." : isNotice ? "등록된 공지사항이 없습니다." : "등록된 뉴스가 없습니다."}
            </p>
          ) : (
            <ol aria-label={`${title} 목록`} className="divide-y divide-border border-b border-border">
              {items.map((item, index) => (
                <li key={item.id}>
                  <Link
                    href={`/news/${item.id}`}
                    className={`group flex scroll-mt-44 flex-wrap items-center gap-x-3 gap-y-1.5 px-1 py-4 text-xs text-muted-foreground hover:bg-muted/40 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand md:px-0 md:text-center md:text-[13px] ${layout}`}
                  >
                    <span aria-hidden="true" className="hidden tabular-nums md:block">
                      {items.length - index}
                    </span>
                    {!isNotice && (
                      <span className="max-w-full justify-self-center break-keep rounded bg-muted px-2 py-1 text-xs font-medium text-brand">
                        {item.category}
                      </span>
                    )}
                    <span className="order-first w-full min-w-0 md:order-none text-left text-[15px] font-medium leading-relaxed text-foreground [overflow-wrap:anywhere] group-hover:text-brand group-hover:underline">
                      <OwnEntry mine={!!viewer && viewer.id === item.createdById} />
                      {item.title}
                    </span>
                    <span className="min-w-0 break-words">{item.region}</span>
                    <time dateTime={noticeDateInput(item.createdAt)} className="whitespace-nowrap tabular-nums">
                      {formatNoticeDate(item.createdAt)}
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
