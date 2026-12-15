import { notFound } from "next/navigation";
import { getPost } from "@/lib/data";
import { auth } from "@/lib/auth";
import { PostDetailClient } from "@/components/community/post-detail";
import { getSiteUser } from "@/lib/session-kind";
import { getContentActor, isSiteSuperuser } from "@/lib/site-permissions";
import { createMetadata, truncateDescription } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; id: string }>;
}) {
  const { slug, id } = await params;
  const post = await getPost(id);
  if (!post || post.board.slug !== slug) {
    return createMetadata({ title: "게시글", path: `/community/${slug}` });
  }
  return createMetadata({
    title: post.title,
    description: truncateDescription(post.content),
    path: `/community/${slug}/${id}`,
  });
}

export default async function PostPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; id: string }>;
  searchParams: Promise<{ editComment?: string }>;
}) {
  const { slug, id } = await params;
  const [post, session, query] = await Promise.all([getPost(id), auth(), searchParams]);
  if (!post || post.board.slug !== slug) notFound();

  const siteUser = getSiteUser(session);

  return (
    <PostDetailClient
      key={query.editComment}
      initialEditComment={query.editComment}
      post={post}
      currentUserId={siteUser?.id}
      manageAll={isSiteSuperuser(getContentActor(session))}
    />
  );
}
