import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { AuthWriteLink } from "@/components/ui/auth-write-link";
import { ListSearch } from "@/components/ui/list-search";
import { listQuery, type ListParams } from "@/lib/list-search";
import { BoardPostList } from "@/components/community/board-post-list";
import { BoardTabs } from "@/components/community/board-tabs";
import { getBoardBySlug, getBoards, getPostsByBoard } from "@/lib/data";
import { auth } from "@/lib/auth";
import { getSiteUser } from "@/lib/session-kind";
import { getContentActor, isSiteSuperuser } from "@/lib/site-permissions";
import { createMetadata } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const board = await getBoardBySlug(slug);
  if (!board) {
    return createMetadata({ title: "커뮤니티", path: "/community" });
  }
  return createMetadata({
    title: board.name,
    description: `${board.name} — KAIC 커뮤니티 게시판`,
    path: `/community/${slug}`,
  });
}

export default async function BoardPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<ListParams & { page?: string; view?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const q = listQuery(query);
  const showAll = query.view === "all";
  const requestedPage = Number(query.page);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const [board, boards, session] = await Promise.all([
    getPostsByBoard(slug, page, q, showAll),
    getBoards(),
    auth(),
  ]);
  if (!board) notFound();

  const siteUser = getSiteUser(session);
  function listHref(all: boolean, page = 1) {
    const params = new URLSearchParams();
    if (q) params.set("q", q);
    if (all) params.set("view", "all");
    if (page > 1) params.set("page", String(page));
    return `/community/${slug}${params.size ? `?${params}` : ""}`;
  }

  return (
    <>
      <PageHeader title={board.name} backHref="/community" />
      <div className="mx-auto max-w-[1356px] px-4 py-8 md:px-6">
        <BoardTabs boards={boards} activeSlug={slug} />
        <ListSearch
          query={q}
          count={board.total}
          filters={showAll ? { view: "all" } : {}}
          placeholder="제목, 내용, 작성자 검색"
          actions={<AuthWriteLink href={`/community/${slug}/new`} label="글쓰기" />}
        >
          {[false, true].map((all) => (
            <Link
              key={String(all)}
              href={listHref(all)}
              scroll={false}
              aria-current={showAll === all ? "true" : undefined}
              className={`inline-flex h-9 items-center rounded-sm border px-3 text-xs font-medium ${
                showAll === all ? "border-foreground bg-foreground text-background" : "border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              {all ? "전체 보기" : "페이지로 보기"}
            </Link>
          ))}
        </ListSearch>
        <BoardPostList
          boardSlug={slug}
          posts={board.posts}
          searching={!!q}
          firstNumber={board.firstNumber}
          currentUserId={siteUser?.id}
          manageAll={isSiteSuperuser(getContentActor(session))}
        />
        {board.totalPages > 1 && (
          <nav aria-label="게시글 페이지" className="mt-4 flex items-center justify-center gap-4 text-sm">
            {board.page > 1 && <Link href={listHref(false, board.page - 1)}>이전</Link>}
            <span>{board.page} / {board.totalPages}</span>
            {board.page < board.totalPages && <Link href={listHref(false, board.page + 1)}>다음</Link>}
          </nav>
        )}
      </div>
    </>
  );
}
