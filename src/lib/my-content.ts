import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getContentActor } from "@/lib/site-permissions";
import { galleryAlbumPathId } from "@/lib/gallery-slug";
import { guideCategoryNewPathBySlug, guidePublicSlug } from "@/data/guide";
import { newsSections, newsTypeOf } from "@/lib/news-type";

export type ContentKind = "행사" | "게시글" | "댓글" | "동호회" | "생활 가이드" | "기업" | "뉴스" | "공지사항" | "갤러리" | "한인회보";
export type MyEntry = {
  kind: ContentKind;
  id: string;
  title: string;
  createdAt: Date;
  href: string;
  editHref: string;
};

// Resolve ownership from the authenticated account, including for root. Never accept a user ID from the URL.
export async function getMyContent() {
  const actor = getContentActor(await auth());
  if (!actor) return null;
  const canPublish = actor.role === "SUPER_ADMIN" || actor.role === "CONTENT_ADMIN";
  const basic = { id: true, createdAt: true } as const;
  const titled = { ...basic, title: true } as const;
  const [user, boards, categories] = await Promise.all([
    prisma.user.findUnique({
      where: { id: actor.id },
      select: {
        posts: { select: { ...titled, board: { select: { slug: true } } } },
        comments: { select: { ...basic, content: true, post: { select: { id: true, board: { select: { slug: true } } } } } },
        createdEvents: { select: titled },
        createdGuides: { select: titled },
        businesses: { select: { ...basic, name: true } },
        ledClubs: { select: { ...basic, name: true, slug: true } },
        eventRegs: { select: { createdAt: true, event: { select: { id: true, title: true, date: true } } }, orderBy: { createdAt: "desc" } },
        createdNews: canPublish && { select: { ...titled, category: true, published: true } },
        createdAlbums: canPublish && { select: { ...titled, slug: true, published: true } },
        createdIssues: canPublish && { select: { ...titled, volume: true, slug: true, published: true } },
      },
    }),
    prisma.board.findMany({ select: { name: true, slug: true }, orderBy: { order: "asc" } }),
    prisma.guideCategory.findMany({ select: { id: true, name: true, slug: true, nameEn: true }, orderBy: { order: "asc" } }),
  ]);
  if (!user) return null;

  const entries: MyEntry[] = [];
  function add(kind: ContentKind, row: { id: string; createdAt: Date }, title: string, href: string, editHref = `${href}/edit`) {
    entries.push({ kind, id: row.id, createdAt: row.createdAt, title, href, editHref });
  }
  for (const row of user.createdEvents) add("행사", row, row.title, `/events/${row.id}`);
  for (const row of user.posts) add("게시글", row, row.title, `/community/${row.board.slug}/${row.id}`);
  for (const row of user.comments) {
    const path = `/community/${row.post.board.slug}/${row.post.id}`;
    const anchor = `#comment-${row.id}`;
    const preview = row.content.length > 100 ? `${row.content.slice(0, 100)}…` : row.content;
    add("댓글", row, preview, path + anchor, `${path}?editComment=${row.id}${anchor}`);
  }
  for (const row of user.ledClubs) add("동호회", row, row.name, `/clubs/${encodeURIComponent(row.slug)}`);
  for (const row of user.createdGuides) add("생활 가이드", row, row.title, `/guide/${row.id}`);
  for (const row of user.businesses) add("기업", row, row.name, `/business/${row.id}`);
  for (const row of user.createdNews ?? []) {
    const section = newsSections[newsTypeOf(row)];
    const edit = `${section.href}/${row.id}`;
    add(section.label, row, row.title, row.published ? `/news/${row.id}` : edit, edit);
  }
  for (const row of user.createdAlbums ?? []) {
    const edit = `/admin/gallery/${row.id}`;
    add("갤러리", row, row.title, row.published ? `/gallery/${galleryAlbumPathId(row)}` : edit, edit);
  }
  for (const row of user.createdIssues ?? []) {
    const edit = `/admin/magazine/${row.id}?edit=1`;
    add("한인회보", row, `${row.volume}호 · ${row.title}`, row.published ? `/magazine/${row.slug}` : edit, edit);
  }
  entries.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  const destinations = [
    { label: "행사", href: "/events/new" },
    { label: "동호회 소개", href: "/clubs/new" },
    { label: "한인 기업", href: "/business/new" },
    ...boards.map((b) => ({ label: `게시글 · ${b.name}`, href: `/community/${b.slug}/new` })),
    ...categories.map((c) => ({ label: `생활 가이드 · ${c.name}`, href: guideCategoryNewPathBySlug(guidePublicSlug(c)) })),
    ...(canPublish ? [
      { label: "뉴스", href: "/admin/news/new" },
      { label: "공지사항", href: "/admin/notices/new" },
      { label: "갤러리", href: "/admin/gallery/new" },
      { label: "한인회보", href: "/admin/magazine/new" },
    ] : []),
  ];
  return { entries, destinations, registrations: user.eventRegs.map(({ event }) => event) };
}
