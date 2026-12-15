import { prisma } from "@/lib/prisma";
import { AdminPostsList } from "@/components/admin/admin-posts-list";
import { auth } from "@/lib/auth";
import { getContentActor, isSiteSuperuser } from "@/lib/site-permissions";

export const dynamic = "force-dynamic";

export default async function AdminPostsPage() {
  const posts = await prisma.post.findMany({
    select: {
      id: true, title: true,
      author: { select: { name: true } },
      board: { select: { name: true, slug: true } },
    },
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
  });
  return <AdminPostsList posts={posts} canEdit={isSiteSuperuser(getContentActor(await auth()))} />;
}
