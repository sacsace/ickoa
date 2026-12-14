import { prisma } from "@/lib/prisma";
import {
  magazineIssues as staticIssues,
  type MagazineIssue,
} from "@/data/dynamic-korean";

type DbIssue = Awaited<ReturnType<typeof prisma.magazineIssue.findMany>>[number];

function mergeWithStaticContent(db: DbIssue): MagazineIssue {
  const staticIssue = staticIssues.find((s) => s.id === db.slug);
  return {
    id: db.slug,
    volume: db.volume,
    title: db.title,
    subtitle: db.subtitle,
    publishedAt: db.publishedAt,
    coverImage: db.coverImage,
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

export async function getPublishedMagazineIssues(): Promise<MagazineIssue[]> {
  const dbIssues = await prisma.magazineIssue.findMany({
    where: { published: true },
    orderBy: { volume: "desc" },
  });

  if (dbIssues.length > 0) {
    return dbIssues.map(mergeWithStaticContent);
  }

  return initialIssues();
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
  const issue = await prisma.magazineIssue.findFirst({
    where: { published: true },
    orderBy: { volume: "desc" },
  });
  return issue ? mergeWithStaticContent(issue) : (await initialIssues())[0] ?? null;
}

export async function getAllMagazineIssuesAdmin() {
  return prisma.magazineIssue.findMany({
    orderBy: { volume: "desc" },
  });
}
