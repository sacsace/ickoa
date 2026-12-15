import { prisma } from "@/lib/prisma";
import {
  magazineCoverImage,
  magazineMeta,
  magazineIssues as staticIssues,
  type MagazineIssue,
} from "@/data/dynamic-korean";

type DbIssue = Awaited<ReturnType<typeof prisma.magazineIssue.findMany>>[number];

function mergeWithStaticContent(db: DbIssue): MagazineIssue {
  const staticIssue = staticIssues.find((s) => s.id === db.slug);
  return {
    id: db.slug,
    volume: db.volume,
    // 기존 회보의 기본 제목만 새 명칭으로 표시하고 특집호 제목은 유지한다.
    title: /^(?:다이나믹 코리안|dynamic korean|한인회보)$/i.test(db.title.trim()) ? magazineMeta.nameKo : db.title,
    subtitle: db.subtitle,
    publishedAt: db.publishedAt,
    coverImage: magazineCoverImage(db.coverImage),
    pdfUrl: db.pdfUrl,
    editorNote: db.editorNote ?? staticIssue?.editorNote,
    editorNoteEn: staticIssue?.editorNoteEn,
    sections: staticIssue?.sections ?? [],
  };
}

async function initialIssues() {
  const existing = await prisma.magazineIssue.findFirst({ select: { id: true } });
  return existing ? [] : staticIssues;
}

export async function getPublishedMagazineIssues(limit?: number, viewerId?: string): Promise<MagazineIssue[]> {
  const dbIssues = await prisma.magazineIssue.findMany({
    where: { published: true },
    orderBy: { volume: "desc" },
    take: limit,
  });

  if (dbIssues.length > 0) {
    return dbIssues.map((issue) => ({
      ...mergeWithStaticContent(issue),
      mine: !!viewerId && viewerId === issue.createdById,
    }));
  }

  return (await initialIssues()).slice(0, limit);
}

export async function getHomeMagazineIssues() {
  const issues = await getPublishedMagazineIssues(4);
  // Keep the full table of contents and editorial notes off the homepage.
  return issues.map(({ id, volume, title, subtitle, publishedAt, coverImage, pdfUrl }) => ({
    id, volume, title, subtitle, publishedAt, coverImage, pdfUrl,
  }));
}

export async function getMagazineIssue(slug: string): Promise<MagazineIssue | null> {
  const db = await prisma.magazineIssue.findUnique({
    where: { slug },
  });

  if (db) {
    if (!db.published) return null;
    return mergeWithStaticContent(db);
  }

  return (await initialIssues()).find((i) => i.id === slug) ?? null;
}

export async function getLatestMagazineIssue(): Promise<MagazineIssue | null> {
  return (await getPublishedMagazineIssues(1))[0] ?? null;
}

export async function getAllMagazineIssuesAdmin() {
  return prisma.magazineIssue.findMany({
    orderBy: { volume: "desc" },
  });
}
