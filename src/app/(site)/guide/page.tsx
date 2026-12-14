import { PageHeader } from "@/components/ui/page-header";
import { GuideCategoryGrid } from "@/components/guide/guide-category-grid";
import { GuideTopicNav } from "@/components/guide/guide-topic-nav";
import { getGuideCategories } from "@/lib/data";
import { guideDisplayName } from "@/data/guide";
import { ListSearch } from "@/components/ui/list-search";
import { listQuery, matchesQuery, type ListParams } from "@/lib/list-search";
import { createMetadata } from "@/lib/seo";

export const metadata = createMetadata({
  title: "첸나이 생활 가이드",
  description: "첸나이 정착, 비자, 생활 정보 가이드",
  path: "/guide",
});

export const dynamic = "force-dynamic";

export default async function GuidePage({ searchParams }: { searchParams: Promise<ListParams> }) {
  const query = listQuery(await searchParams);
  const categories = await getGuideCategories();
  const filtered = categories.filter((item) => matchesQuery(query, guideDisplayName(item.name), item.name, item.nameEn));

  return (
    <>
      <PageHeader
        title="첸나이 생활 가이드"
        subtitle="카테고리를 선택하면 세부 안내를 확인할 수 있습니다"
      />
      <div className="mx-auto w-full max-w-[1356px] px-4 py-12 md:px-6 lg:px-8">
        <GuideTopicNav categories={categories} />
        <ListSearch query={query} count={filtered.length} placeholder="생활 가이드 카테고리 검색" />
        {query && !filtered.length ? (
          <p className="py-12 text-center text-sm text-muted-foreground">검색 결과가 없습니다.</p>
        ) : (
          <GuideCategoryGrid categories={filtered} />
        )}
      </div>
    </>
  );
}
