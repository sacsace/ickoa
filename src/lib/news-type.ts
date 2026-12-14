import type { Prisma } from "@prisma/client";

export const NOTICE_CATEGORY = "공지사항";
export const HOME_NOTICE_LIMIT = 6;

export const newsDateOrder: Prisma.NewsOrderByWithRelationInput[] = [
  { createdAt: "desc" },
  { id: "desc" },
];

export const newsSections = {
  notice: { href: "/admin/notices", label: NOTICE_CATEGORY },
  news: { href: "/admin/news", label: "뉴스" },
} as const;

export type NewsType = keyof typeof newsSections;

// Earlier posts used a title prefix instead of a dedicated category.
const noticeCategories = ["공지", NOTICE_CATEGORY];
const noticePrefixes = noticeCategories.map((category) => `[${category}]`);

export function newsTypeOf(post: { category: string; title: string }): NewsType {
  return noticeCategories.includes(post.category) ||
    noticePrefixes.some((prefix) => post.title.startsWith(prefix))
    ? "notice"
    : "news";
}

const notices: Prisma.NewsWhereInput = {
  OR: [
    { category: { in: noticeCategories } },
    ...noticePrefixes.map((startsWith) => ({ title: { startsWith } })),
  ],
};

export function newsFilter(type?: NewsType): Prisma.NewsWhereInput {
  if (!type) return {};
  return type === "notice" ? notices : { NOT: notices };
}
