import { notFound, redirect } from "next/navigation";
import { newsFilter, newsSections, newsTypeOf, type NewsType } from "@/lib/news-type";
import { prisma } from "@/lib/prisma";

export function getAdminNews(type: NewsType) {
  return prisma.news.findMany({
    where: newsFilter(type),
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: { id: true, title: true, category: true, region: true, createdAt: true, published: true },
  });
}

export async function getAdminNewsForEdit(id: string, type: NewsType) {
  const post = await prisma.news.findUnique({ where: { id } });
  if (!post) notFound();

  // Keep existing edit links working after separating notices from news.
  const section = newsTypeOf(post);
  if (section !== type) redirect(`${newsSections[section].href}/${id}`);
  return post;
}
