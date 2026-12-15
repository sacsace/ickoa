import { cache } from "react";
import { containsText } from "@/lib/list-search";
import { newsDateOrder, newsFilter, type NewsType } from "@/lib/news-type";
import { prisma } from "@/lib/prisma";
import { guidePublicSlug } from "@/data/guide";
import { newsCoverImage } from "@/lib/sanitize-html";

export async function getNews(limit?: number, type?: NewsType) {
  const rows = await prisma.news.findMany({
    where: { published: true, ...newsFilter(type) },
    orderBy: newsDateOrder,
    ...(limit ? { take: limit } : {}),
    select: {
      id: true,
      title: true,
      category: true,
      region: true,
      image: true,
      content: true,
      createdAt: true,
    },
  });

  return rows.map(({ content, image, ...rest }) => ({
    ...rest,
    image: newsCoverImage({ image, content }),
  }));
}

export async function getNewsList(type: NewsType, query = "") {
  const text = containsText(query);
  return prisma.news.findMany({
    where: {
      published: true,
      ...newsFilter(type),
      ...(text.contains && {
        AND: [{ OR: [{ title: text }, { content: text }, { category: text }, { region: text }] }],
      }),
    },
    orderBy: newsDateOrder,
    select: { id: true, title: true, category: true, region: true, createdAt: true, createdById: true },
  });
}

export async function getNoticeHeadlines(limit?: number) {
  return prisma.news.findMany({
    where: { published: true, ...newsFilter("notice") },
    orderBy: newsDateOrder,
    take: limit,
    select: { id: true, title: true, region: true, createdAt: true },
  });
}

export async function getBusinesses(filters?: {
  category?: string;
  region?: string;
  q?: string;
}) {
  const text = containsText(filters?.q ?? "");
  return prisma.business.findMany({
    where: {
      ...(filters?.category ? { category: filters.category } : {}),
      ...(filters?.region ? { region: filters.region } : {}),
      ...(text.contains
        ? {
            OR: [
              { name: text },
              { nameEn: text },
              { region: text },
              { category: text },
              { hideAddress: false, address: text },
            ],
          }
        : {}),
    },
    orderBy: { name: "asc" },
  });
}

export async function getBusinessCategories() {
  return prisma.businessCategory.findMany({
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: { id: true, name: true, nameEn: true, slug: true, order: true },
  });
}

export async function getBusinessCategoryNames() {
  const categories = await getBusinessCategories();
  return categories.map((c) => c.name);
}

export async function getDashboardItems() {
  return prisma.dashboardItem.findMany({ orderBy: { type: "asc" } });
}

export async function getBoards(limit?: number) {
  return prisma.board.findMany({
    include: { _count: { select: { posts: true } } },
    orderBy: { order: "asc" },
    ...(limit ? { take: limit } : {}),
  });
}

export async function getEvents(limit?: number, upcomingOnly = false) {
  return prisma.event.findMany({
    where: upcomingOnly ? { date: { gte: new Date() } } : undefined,
    include: { _count: { select: { registrations: true } } },
    orderBy: { date: "asc" },
    ...(limit ? { take: limit } : {}),
  });
}

export async function getClubs(limit?: number, q?: string) {
  const text = containsText(q ?? "");
  return prisma.club.findMany({
    where: text.contains
      ? {
          OR: [{ name: text }, { description: text }, { leader: { name: text } }],
        }
      : undefined,
    include: {
      leader: { select: { id: true, name: true } },
    },
    orderBy: { order: "asc" },
    ...(limit ? { take: limit } : {}),
  });
}

export async function getGuides(category?: string) {
  return prisma.guide.findMany({
    where: {
      region: "Chennai",
      ...(category ? { category } : {}),
    },
    orderBy: [{ order: "asc" }, { title: "asc" }],
  });
}

export async function getGuideCategories() {
  const [categories, counts] = await Promise.all([
    prisma.guideCategory.findMany({
      orderBy: [{ order: "asc" }, { name: "asc" }],
    }),
    prisma.guide.groupBy({
      by: ["category"],
      _count: { _all: true },
    }),
  ]);

  const countMap = new Map(counts.map((c) => [c.category, c._count._all]));

  return categories.map((cat) => ({
    ...cat,
    itemCount: countMap.get(cat.name) ?? 0,
  }));
}

export async function getGuideCategoryBySlug(slug: string) {
  let decoded = slug;
  try {
    decoded = decodeURIComponent(slug);
  } catch {
    /* keep raw */
  }
  const variants = Array.from(
    new Set([slug, decoded, decoded.normalize("NFC"), decoded.normalize("NFD")]),
  );
  const direct = await prisma.guideCategory.findFirst({
    where: { OR: variants.map((value) => ({ slug: value })) },
  });
  if (direct) return direct;

  const categories = await prisma.guideCategory.findMany();
  return (
    categories.find((category) => variants.includes(guidePublicSlug(category))) ??
    null
  );
}

export function getBoardBySlug(slug: string) {
  return prisma.board.findUnique({ where: { slug } });
}

export async function getPostsByBoard(slug: string, requestedPage: number, query = "", showAll = false) {
  const board = await getBoardBySlug(slug);
  if (!board) return null;
  const text = containsText(query);
  const where = {
    boardId: board.id,
    ...(text.contains && { OR: [{ title: text }, { content: text }, { author: { name: text } }] }),
  };
  const total = await prisma.post.count({ where });
  const pageSize = 20;
  const totalPages = showAll ? 1 : Math.max(1, Math.ceil(total / pageSize));
  const page = Math.min(requestedPage, totalPages);
  const skip = (page - 1) * pageSize;
  const posts = await prisma.post.findMany({
    where, skip, take: showAll ? undefined : pageSize,
    orderBy: [{ createdAt: "desc" }, { id: "desc" }],
    select: {
      id: true,
      title: true,
      createdAt: true,
      author: { select: { id: true, name: true } },
      _count: { select: { comments: true, likes: true } },
    },
  });
  return { ...board, posts, total, page, totalPages, firstNumber: total - skip };
}

export const getPost = cache(async (id: string) => {
  return prisma.post.findUnique({
    where: { id },
    include: {
      author: { select: { id: true, name: true, image: true } },
      board: true,
      comments: {
        include: { author: { select: { id: true, name: true, image: true } } },
        orderBy: { createdAt: "asc" },
      },
      attachments: true,
      _count: { select: { likes: true } },
    },
  });
});
