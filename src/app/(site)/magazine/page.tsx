import Link from "next/link";
import { redirect } from "next/navigation";
import { Download } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { MagazinePdfCoverLazy } from "@/components/magazine/magazine-pdf-cover-lazy";
import { getPublishedMagazineIssues } from "@/lib/magazine-data";
import { ListSearch } from "@/components/ui/list-search";
import { listQuery, matchesQuery, type ListParams } from "@/lib/list-search";
import { magazineMeta } from "@/data/dynamic-korean";
import { createMetadata } from "@/lib/seo";
import { auth } from "@/lib/auth";
import { getContentActor } from "@/lib/site-permissions";
import { OwnEntry } from "@/components/ui/own-entry";

export const dynamic = "force-dynamic";

export const metadata = createMetadata({
  title: magazineMeta.nameKo,
  description: "재인도 첸나이 한인회보 PDF 아카이브",
  path: "/magazine",
});

export default async function MagazinePage({
  searchParams,
}: {
  searchParams: Promise<ListParams & { view?: string }>;
}) {
  const params = await searchParams;
  const { view } = params;
  const query = listQuery(params);
  const viewer = getContentActor(await auth());
  const allIssues = await getPublishedMagazineIssues(undefined, viewer?.id);
  if (allIssues[0] && (view === "latest" || view === "read")) {
    redirect(`/magazine/${allIssues[0].id}${view === "read" ? "/read" : ""}`);
  }
  const issues = allIssues.filter((issue) =>
    matchesQuery(query, issue.title, issue.subtitle, `Vol.${issue.volume}`, `${issue.volume}호`, issue.publishedAt),
  );

  return (
    <>
      <PageHeader
        title={magazineMeta.nameKo}
        subtitle="재인도 첸나이 한인회보 · Korean Association in Chennai Newsletter"
      />
      <div className="mx-auto max-w-7xl px-4 py-12 md:px-8">
        <p className="mb-6 max-w-2xl text-muted-foreground">
          {magazineMeta.website} · {magazineMeta.email} · {magazineMeta.adminEmail}
        </p>

        <ListSearch query={query} count={issues.length} placeholder="회보 제목, 호수, 발행월 검색" />
        <div className="grid grid-cols-[repeat(auto-fill,minmax(0,16.8rem))] justify-center gap-6 md:justify-start">
          {issues.map((issue, index) => (
            <article key={issue.id} className="community-card flex min-w-0 flex-col overflow-hidden">
              <Link href={`/magazine/${issue.id}`} className="group block flex-1">
                <div className="relative aspect-[3/4] transition-transform group-hover:scale-[1.02]">
                  <MagazinePdfCoverLazy
                    defer={index >= 2}
                    slug={issue.id}
                    pdfUrl={issue.pdfUrl}
                    coverImage={issue.coverImage}
                    alt={`Vol.${issue.volume}`}
                    sizes="269px"
                  />
                </div>
                <div className="p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="tag-pill tag-pill-saffron">VOL.{issue.volume}</span>
                    <span className="text-xs tabular-nums text-muted-foreground">{issue.publishedAt}</span>
                  </div>
                  <h2 className="font-display mt-2 break-keep text-sm font-bold leading-snug">
                    <OwnEntry mine={!!issue.mine} />{issue.title}
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">{issue.subtitle}</p>
                </div>
              </Link>
              {issue.pdfUrl && (
                <div className="flex gap-2 border-t border-border px-3.5 py-2.5">
                  <Link
                    href={`/magazine/${issue.id}/read`}
                    className="inline-flex h-8 flex-1 items-center justify-center rounded-full bg-brand text-xs font-medium text-white hover:bg-brand-dark"
                  >
                    웹에서 보기
                  </Link>
                  <a
                    href={issue.pdfUrl}
                    download
                    aria-label={`Vol.${issue.volume} PDF 다운로드`}
                    className="inline-flex h-8 w-10 items-center justify-center rounded-full border border-border hover:bg-muted"
                  >
                    <Download className="h-4 w-4" />
                  </a>
                </div>
              )}
            </article>
          ))}
        </div>

        {issues.length === 0 && (
          <p className="py-16 text-center text-muted-foreground">
            {query ? "검색 결과가 없습니다." : "등록된 한인회보가 없습니다."}
          </p>
        )}
      </div>
    </>
  );
}
