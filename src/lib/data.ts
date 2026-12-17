import { cache } from "react";
import { containsText } from "@/lib/list-search";
import { newsDateOrder, newsFilter, type NewsType } from "@/lib/news-type";
import { prisma } from "@/lib/prisma";
import { guidePublicSlug } from "@/data/guide";
import { newsCoverImage } from "@/lib/sanitize-html";
import { directorySort, sortBusinesses } from "@/lib/business-sort";
import { businessForViewer, visibleDirectoryFields } from "@/lib/business-visibility";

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

type BusinessFilters = {
  category?: string;
  region?: string;
  q?: string;
};

function businessWhere(filters: BusinessFilters = {}) {
  const text = containsText(filters.q ?? "");
  return {
    category: typeof filters.category === "string" ? filters.category || undefined : undefined,
    region: filters.region || undefined,
    OR: text.contains ? [
      { name: text }, { nameEn: text }, { region: text }, { category: text },
      { hideAddress: false, address: text },
    ] : undefined,
  };
}

export async function getBusinesses(filters?: BusinessFilters) {
  return prisma.business.findMany({ where: businessWhere(filters), orderBy: { name: "asc" } });
}

export type DirectoryParams = BusinessFilters & {
  sort?: string; order?: string; page?: string; view?: string; mine?: string;
};

export async function getBusinessPage(params: DirectoryParams, userId: string | null) {
  const sort = directorySort(params.sort, params.order);
  const where = { ...businessWhere(params), ownerId: params.mine === "1" ? userId : undefined };
  const pageSize = 20;
  const all = params.view === "all";
  if (params.mine === "1" && !userId) throw new Error("로그인이 필요합니다.");
  if (all) {
    const items = await prisma.business.findMany({ where });
    const rows = sortBusinesses(items.map((item) => businessForViewer(item, userId)), sort);
    return { rows, sort, page: 1, totalPages: 1, totalCount: rows.length, all };
  }

  // Keep Korean numeric ordering identical across database locales. Only fetch
  // the active sort keys for the complete result, then hydrate the requested page.
  const key = sort.key;
  const keys = await prisma.business.findMany({
    where,
    select: {
      id: true, name: true, category: true, region: key === "region",
      ownerId: key === "phone" || key === "website" || key === "address",
      phone: key === "phone", contactPhone: key === "phone", hideContactPhone: key === "phone",
      address: key === "address", hideAddress: key === "address",
      website: key === "website", hideWebsite: key === "website",
    },
  });
  const totalPages = Math.max(1, Math.ceil(keys.length / pageSize));
  const requested = Number(params.page);
  const page = Number.isSafeInteger(requested) ? Math.min(totalPages, Math.max(1, requested)) : 1;
  const start = (page - 1) * pageSize;
  const selected = sortBusinesses(keys.map((item) => visibleDirectoryFields(item, userId)), sort)
    .slice(start, start + pageSize);
  const businesses = await prisma.business.findMany({
    where: { ...where, id: { in: selected.map(({ business }) => business.id) } },
  });
  const byId = new Map(businesses.map((business) => [business.id, business]));
  const rows = selected.flatMap(({ business: { id }, number }) => {
    const business = byId.get(id);
    return business ? [{ business: businessForViewer(business, userId), number }] : [];
  });
  return { rows, sort, page, totalPages, totalCount: keys.length, all };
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
