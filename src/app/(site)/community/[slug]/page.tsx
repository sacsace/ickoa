import Link from "next/link";
import { notFound } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { BoardPostList } from "@/components/community/board-post-list";
import { BoardTabs } from "@/components/community/board-tabs";
import { getBoardBySlug, getBoards, getPostsByBoard } from "@/lib/data";
import { auth } from "@/lib/auth";
import { getSiteUser } from "@/lib/session-kind";
import { isSiteSuperuser } from "@/lib/site-permissions";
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
  searchParams: Promise<{ page?: string }>;
}) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const requestedPage = Number(query.page);
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
  const [board, boards, session] = await Promise.all([
    getPostsByBoard(slug, page),
    getBoards(),
    auth(),
  ]);
  if (!board) notFound();

  const siteUser = getSiteUser(session);

  return (
    <>
      <PageHeader title={board.name} backHref="/community" />
      <div className="mx-auto max-w-[1356px] px-4 py-8 md:px-6">
        <BoardTabs boards={boards} activeSlug={slug} />
        <BoardPostList
          boardSlug={slug}
          posts={board.posts}
          firstNumber={board.firstNumber}
          currentUserId={siteUser?.id}
          manageAll={isSiteSuperuser(siteUser)}
        />
        {board.totalPages > 1 && (
          <nav aria-label="게시글 페이지" className="mt-4 flex items-center justify-center gap-4 text-sm">
            {board.page > 1 && <Link href={`?page=${board.page - 1}`}>이전</Link>}
            <span>{board.page} / {board.totalPages}</span>
            {board.page < board.totalPages && <Link href={`?page=${board.page + 1}`}>다음</Link>}
          </nav>
        )}
      </div>
    </>
  );
}
