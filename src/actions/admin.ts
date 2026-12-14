"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { magazineCoverImage, magazineMeta } from "@/data/dynamic-korean";
import { magazineCoverError, MAX_PDF_BYTES } from "@/lib/magazine-size";
import { appendMagazinePart, finishMagazinePdf } from "@/lib/magazine-upload";
import { auth } from "@/lib/auth";
import { parseEventDate } from "@/lib/event-time";
import { revalidateHome } from "@/lib/home-cache";
import { newsSections, NOTICE_CATEGORY } from "@/lib/news-type";
import { applyNoticeDate } from "@/lib/notice-date";
import { slugifyClub } from "@/lib/clubs";
import { prisma } from "@/lib/prisma";
import { resolveMapsUrlCoords } from "@/lib/google-maps-url";
import { firstImageSrcFromHtml, newsCoverImage } from "@/lib/sanitize-html";
import { galleryBytes, galleryImageError, MAX_GALLERY_BYTES } from "@/lib/gallery-images";
import { appendUploadPart, finishUpload } from "@/lib/upload-parts";
import { getAdminUser } from "@/lib/session-kind";
import { Prisma, type Role } from "@prisma/client";

const ADMIN_ROLES: Role[] = [
  "SUPER_ADMIN",
  "CONTENT_ADMIN",
  "COMMUNITY_ADMIN",
  "EVENT_ADMIN",
];

async function requireAdmin(roles: Role[]) {
  const session = await auth();
  const admin = getAdminUser(session);
  if (!admin || !roles.includes(admin.role as Role)) {
    throw new Error("Unauthorized");
  }
  return { ...session!, user: { ...session!.user, ...admin, id: admin.id } };
}

type NewsInput = {
  title: string;
  content: string;
  region: string;
  image?: string;
} & ({ type: "notice"; noticeDate?: string } | { type?: "news"; category: string });

function newsData(data: NewsInput, originalDate?: Date) {
  const title = data.title.trim();
  const content = data.content.trim();
  if (!title || !content) throw new Error("제목과 내용을 입력해 주세요.");

  return {
    title,
    content,
    category: data.type === "notice" ? NOTICE_CATEGORY : data.category.trim() || "일반",
    ...(data.type === "notice" && data.noticeDate !== undefined
      ? { createdAt: applyNoticeDate(data.noticeDate, originalDate) }
      : {}),
    region: data.region.trim() || "Chennai",
    image: newsCoverImage({ image: data.image, content }) ?? null,
  };
}

function revalidateNews(id?: string) {
  revalidateHome();
  revalidatePath("/news");
  revalidatePath("/admin");
  for (const { href } of Object.values(newsSections)) {
    revalidatePath(href);
    if (id) revalidatePath(`${href}/${id}`);
  }
  if (id) revalidatePath(`/news/${id}`);
}

export async function createNews(data: NewsInput) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  const news = await prisma.news.create({ data: newsData(data) });
  revalidateNews();
  return news;
}

export async function updateNews(id: string, data: NewsInput) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  const original = data.type === "notice" && data.noticeDate !== undefined
    ? await prisma.news.findUniqueOrThrow({ where: { id }, select: { createdAt: true } })
    : null;
  const news = await prisma.news.update({ where: { id }, data: newsData(data, original?.createdAt) });
  revalidateNews(id);
  return news;
}

export async function deleteNews(id: string) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  await prisma.news.delete({ where: { id } });
  revalidateNews(id);
}

function normalizeEventMapsUrl(value?: string) {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  return /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export async function createEvent(data: {
  title: string;
  description: string;
  date: string;
  location: string;
  mapsUrl?: string;
  image?: string;
  maxAttendees: number;
}) {
  await requireAdmin(["SUPER_ADMIN", "EVENT_ADMIN"]);
  const title = data.title.trim();
  const description = data.description.trim();
  const location = data.location.trim();
  const mapsUrl = normalizeEventMapsUrl(data.mapsUrl);
  if (!title || !description || !location) {
    throw new Error("제목, 설명, 장소를 입력해 주세요.");
  }
  const date = parseEventDate(data.date);

  const coords = mapsUrl ? await resolveMapsUrlCoords(mapsUrl) : null;
  const image =
    data.image?.trim() || firstImageSrcFromHtml(description) || null;

  const event = await prisma.event.create({
    data: {
      title,
      description,
      location,
      mapsUrl,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      date,
      image,
      maxAttendees: Math.max(1, Number(data.maxAttendees) || 50),
    },
  });
  revalidatePath("/events");
  revalidateHome();
  revalidatePath("/admin/events");
  return event;
}

export async function updateEvent(
  id: string,
  data: {
    title: string;
    description: string;
    date: string;
    location: string;
    mapsUrl?: string;
    image?: string;
    maxAttendees: number;
  },
) {
  await requireAdmin(["SUPER_ADMIN", "EVENT_ADMIN"]);
  const existing = await prisma.event.findUnique({ where: { id } });
  if (!existing) throw new Error("Not found");

  const title = data.title.trim();
  const description = data.description.trim();
  const location = data.location.trim();
  const mapsUrl = normalizeEventMapsUrl(data.mapsUrl);
  if (!title || !description || !location) {
    throw new Error("제목, 설명, 장소를 입력해 주세요.");
  }
  const date = parseEventDate(data.date);

  const coords = mapsUrl ? await resolveMapsUrlCoords(mapsUrl) : null;
  const image = data.image === undefined ? existing.image : data.image.trim();

  const event = await prisma.event.update({
    where: { id },
    data: {
      title,
      description,
      location,
      mapsUrl,
      lat: coords?.lat ?? null,
      lng: coords?.lng ?? null,
      date,
      image: image || firstImageSrcFromHtml(description),
      maxAttendees: Math.max(1, Number(data.maxAttendees) || 50),
    },
  });
  revalidatePath("/events");
  revalidateHome();
  revalidatePath("/admin/events");
  revalidatePath(`/admin/events/${id}`);
  revalidatePath(`/events/${id}`);
  return event;
}

export async function updateUserRole(userId: string, role: Role) {
  await requireAdmin(["SUPER_ADMIN"]);
  await prisma.user.update({ where: { id: userId }, data: { role } });
  revalidatePath("/admin/users");
  revalidatePath(`/admin/users/${userId}`);
}

export async function deleteUser(userId: string) {
  try {
    const session = await requireAdmin(["SUPER_ADMIN"]);
    const target = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, loginId: true, role: true, name: true, email: true },
    });
    if (!target) return { error: "회원을 찾을 수 없습니다." };
    if (target.loginId === "root" || target.role === "SUPER_ADMIN") {
      return { error: "Root 관리자는 삭제할 수 없습니다." };
    }
    if (target.id === session.user.id) {
      return { error: "본인 계정은 삭제할 수 없습니다." };
    }

    await prisma.user.delete({ where: { id: userId } });
    revalidatePath("/admin/users");
    return {};
  } catch (err) {
    const message =
      err instanceof Error && err.message === "Unauthorized"
        ? "권한이 없습니다."
        : "회원 삭제에 실패했습니다.";
    return { error: message };
  }
}

export async function createAdminUser(data: {
  loginId: string;
  name: string;
  password: string;
  role: Role;
}) {
  await requireAdmin(["SUPER_ADMIN"]);

  const loginId = data.loginId.trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(loginId)) {
    throw new Error("아이디는 3~20자의 영문 소문자, 숫자, 밑줄만 사용할 수 있습니다.");
  }
  if (data.password.length < 6) {
    throw new Error("비밀번호는 6자 이상이어야 합니다.");
  }
  if (!ADMIN_ROLES.includes(data.role)) {
    throw new Error("관리자 역할만 지정할 수 있습니다.");
  }

  const existing = await prisma.user.findUnique({ where: { loginId } });
  if (existing) {
    throw new Error("이미 사용 중인 아이디입니다.");
  }

  const hashed = await bcrypt.hash(data.password, 10);
  await prisma.user.create({
    data: {
      loginId,
      name: data.name.trim(),
      password: hashed,
      role: data.role,
    },
  });
  revalidatePath("/admin/users");
}

export async function resolveReport(reportId: string) {
  await requireAdmin(["SUPER_ADMIN", "COMMUNITY_ADMIN"]);
  await prisma.report.update({
    where: { id: reportId },
    data: { resolved: true },
  });
  revalidatePath("/admin/reports");
  revalidatePath(`/admin/reports/${reportId}`);
}

export async function createBanner(data: {
  title: string;
  image: string;
  link?: string;
  active?: boolean;
}) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  const banner = await prisma.banner.create({ data });
  revalidatePath("/admin/banners");
  return banner;
}

export async function togglePopup(id: string, active: boolean) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  await prisma.popup.update({ where: { id }, data: { active } });
  revalidatePath("/admin/popups");
}

export async function createGuide(data: {
  category: string;
  region: string;
  title: string;
  content: string;
}) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  const guide = await prisma.guide.create({ data });
  revalidatePath("/guide");
  revalidatePath("/admin/guides");
  return guide;
}

function slugifyGuideCategory(name: string) {
  return name
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
}

export async function createGuideCategory(data: {
  name: string;
  nameEn?: string;
  slug?: string;
  order?: number;
}) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  const name = data.name.trim();
  if (!name) throw new Error("카테고리 이름을 입력해 주세요.");

  const slug = (data.slug?.trim() || slugifyGuideCategory(name) || `cat-${Date.now()}`).slice(0, 60);
  const nameEn = data.nameEn?.trim() || null;
  const order = Number.isFinite(data.order) ? Number(data.order) : 0;

  const existing = await prisma.guideCategory.findFirst({
    where: { OR: [{ name }, { slug }] },
  });
  if (existing) throw new Error("이미 같은 이름 또는 슬러그의 카테고리가 있습니다.");

  const category = await prisma.guideCategory.create({
    data: { name, nameEn, slug, order },
  });
  revalidatePath("/guide");
  revalidatePath("/admin/guides");
  revalidatePath("/admin/guides/categories");
  return category;
}

export async function updateGuideCategory(
  id: string,
  data: { name: string; nameEn?: string; slug?: string; order?: number },
) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  const existing = await prisma.guideCategory.findUnique({ where: { id } });
  if (!existing) throw new Error("Not found");

  const name = data.name.trim();
  if (!name) throw new Error("카테고리 이름을 입력해 주세요.");
  const slug = (data.slug?.trim() || slugifyGuideCategory(name) || existing.slug).slice(0, 60);
  const nameEn = data.nameEn?.trim() || null;
  const order = Number.isFinite(data.order) ? Number(data.order) : existing.order;

  const conflict = await prisma.guideCategory.findFirst({
    where: {
      id: { not: id },
      OR: [{ name }, { slug }],
    },
  });
  if (conflict) throw new Error("이미 같은 이름 또는 슬러그의 카테고리가 있습니다.");

  const category = await prisma.guideCategory.update({
    where: { id },
    data: { name, nameEn, slug, order },
  });


  revalidatePath("/guide");
  revalidatePath("/admin/guides");
  revalidatePath("/admin/guides/categories");
  return category;
}

export async function deleteGuideCategory(id: string) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  const existing = await prisma.guideCategory.findUnique({ where: { id } });
  if (!existing) return { error: "카테고리를 찾을 수 없습니다." };

  try {
    await prisma.guideCategory.delete({ where: { id } });
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2003") {
      return { error: "이 분류에 등록된 생활 가이드가 있습니다. 가이드를 다른 분류로 옮긴 후 삭제해 주세요." };
    }
    throw error;
  }
  revalidatePath("/guide");
  revalidatePath("/admin/guides");
  revalidatePath("/admin/guides/categories");
  return {};
}

function slugifyTaxonomy(name: string) {
  return name
    .trim()
    .toLowerCase()
    .replace(/\s+/g, "-")
    .replace(/[^a-z0-9가-힣-_]/g, "")
    .slice(0, 60);
}


export async function createGalleryCategory(data: {
  name: string;
  nameEn?: string;
  slug?: string;
  order?: number;
}) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  const name = data.name.trim();
  if (!name) throw new Error("카테고리 이름을 입력해 주세요.");
  const slug = (data.slug?.trim() || slugifyTaxonomy(name) || `gal-${Date.now()}`).slice(0, 60);
  const nameEn = data.nameEn?.trim() || null;
  const order = Number.isFinite(data.order) ? Number(data.order) : 0;

  const existing = await prisma.galleryCategory.findFirst({
    where: { OR: [{ name }, { slug }] },
  });
  if (existing) throw new Error("이미 같은 이름 또는 슬러그의 카테고리가 있습니다.");

  const category = await prisma.galleryCategory.create({
    data: { name, nameEn, slug, order },
  });
  revalidatePath("/gallery");
  revalidatePath("/admin/gallery");
  revalidatePath("/admin/gallery/categories");
  return category;
}

export async function updateGalleryCategory(
  id: string,
  data: { name: string; nameEn?: string; slug?: string; order?: number },
) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  const existing = await prisma.galleryCategory.findUnique({ where: { id } });
  if (!existing) throw new Error("Not found");

  const name = data.name.trim();
  if (!name) throw new Error("카테고리 이름을 입력해 주세요.");
  const slug = (data.slug?.trim() || slugifyTaxonomy(name) || existing.slug).slice(0, 60);
  const nameEn = data.nameEn?.trim() || null;
  const order = Number.isFinite(data.order) ? Number(data.order) : existing.order;

  const conflict = await prisma.galleryCategory.findFirst({
    where: { id: { not: id }, OR: [{ name }, { slug }] },
  });
  if (conflict) throw new Error("이미 같은 이름 또는 슬러그의 카테고리가 있습니다.");

  const category = await prisma.galleryCategory.update({
    where: { id },
    data: { name, nameEn, slug, order },
  });


  revalidatePath("/gallery");
  revalidatePath("/admin/gallery");
  revalidatePath("/admin/gallery/categories");
  return category;
}

export async function deleteGalleryCategory(id: string) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  const existing = await prisma.galleryCategory.findUnique({ where: { id } });
  if (!existing) throw new Error("Not found");

  const albumCount = await prisma.galleryAlbum.count({
    where: { category: existing.slug },
  });
  if (albumCount > 0) {
    throw new Error(`이 카테고리에 앨범 ${albumCount}건이 있어 삭제할 수 없습니다.`);
  }

  await prisma.galleryCategory.delete({ where: { id } });
  revalidatePath("/gallery");
  revalidatePath("/admin/gallery");
  revalidatePath("/admin/gallery/categories");
}

export async function createBoard(data: {
  name: string;
  slug?: string;
  icon?: string;
  order?: number;
}) {
  await requireAdmin(["SUPER_ADMIN", "COMMUNITY_ADMIN", "CONTENT_ADMIN"]);
  const name = data.name.trim();
  if (!name) throw new Error("게시판 이름을 입력해 주세요.");
  const slug = (data.slug?.trim() || slugifyTaxonomy(name) || `board-${Date.now()}`).slice(0, 60);
  const icon = data.icon?.trim() || null;
  const order = Number.isFinite(data.order) ? Number(data.order) : 0;

  const existing = await prisma.board.findFirst({
    where: { OR: [{ name }, { slug }] },
  });
  if (existing) throw new Error("이미 같은 이름 또는 슬러그의 게시판이 있습니다.");

  const board = await prisma.board.create({ data: { name, slug, icon, order } });
  revalidatePath("/community");
  revalidatePath("/admin/boards");
  return board;
}

export async function updateBoard(
  id: string,
  data: { name: string; slug?: string; icon?: string; order?: number },
) {
  await requireAdmin(["SUPER_ADMIN", "COMMUNITY_ADMIN", "CONTENT_ADMIN"]);
  const existing = await prisma.board.findUnique({ where: { id } });
  if (!existing) throw new Error("Not found");

  const name = data.name.trim();
  if (!name) throw new Error("게시판 이름을 입력해 주세요.");
  const slug = (data.slug?.trim() || slugifyTaxonomy(name) || existing.slug).slice(0, 60);
  const icon = data.icon?.trim() || null;

  const conflict = await prisma.board.findFirst({
    where: { id: { not: id }, OR: [{ name }, { slug }] },
  });
  if (conflict) throw new Error("이미 같은 이름 또는 슬러그의 게시판이 있습니다.");

  const order = Number.isFinite(data.order) ? Number(data.order) : existing.order;
  const board = await prisma.board.update({
    where: { id },
    data: { name, slug, icon, order },
  });
  revalidatePath("/community");
  revalidatePath(`/community/${existing.slug}`);
  revalidatePath(`/community/${slug}`);
  revalidatePath("/admin/boards");
  return board;
}

export async function deleteBoard(id: string) {
  await requireAdmin(["SUPER_ADMIN", "COMMUNITY_ADMIN", "CONTENT_ADMIN"]);
  const existing = await prisma.board.findUnique({ where: { id } });
  if (!existing) throw new Error("Not found");

  const postCount = await prisma.post.count({ where: { boardId: id } });
  if (postCount > 0) {
    throw new Error(`이 게시판에 글 ${postCount}건이 있어 삭제할 수 없습니다.`);
  }

  await prisma.board.delete({ where: { id } });
  revalidatePath("/community");
  revalidatePath("/admin/boards");
}

async function resolveClubLeaderId(leaderEmail?: string | null) {
  const email = leaderEmail?.trim().toLowerCase();
  if (!email) return null;
  const user = await prisma.user.findFirst({
    where: { email: { equals: email, mode: "insensitive" } },
    select: { id: true },
  });
  if (!user) throw new Error("그룹장으로 지정할 회원을 찾을 수 없습니다. (이메일 확인)");
  return user.id;
}

async function ensureClubLeaderMembership(clubId: string, leaderId: string) {
  await prisma.clubMember.upsert({
    where: { clubId_userId: { clubId, userId: leaderId } },
    update: { role: "leader", status: "APPROVED" },
    create: {
      clubId,
      userId: leaderId,
      role: "leader",
      status: "APPROVED",
    },
  });
}

export async function createClub(data: {
  name: string;
  slug?: string;
  description?: string;
  icon?: string;
  order?: number;
  leaderEmail?: string;
}) {
  await requireAdmin(["SUPER_ADMIN", "COMMUNITY_ADMIN", "CONTENT_ADMIN"]);
  const name = data.name.trim();
  if (!name) throw new Error("동호회 이름을 입력해 주세요.");
  const slug = (data.slug?.trim() || slugifyClub(name)).slice(0, 60);
  const description = data.description?.trim() || null;
  const icon = data.icon?.trim() || null;
  const order = Number.isFinite(data.order) ? Number(data.order) : 0;
  const leaderId = await resolveClubLeaderId(data.leaderEmail);
  if (!leaderId) throw new Error("그룹장 이메일을 입력해 주세요.");

  const existing = await prisma.club.findFirst({
    where: { OR: [{ name }, { slug }] },
  });
  if (existing) throw new Error("이미 같은 이름 또는 슬러그의 동호회가 있습니다.");

  const club = await prisma.club.create({
    data: { name, slug, description, icon, order, leaderId },
  });
  await ensureClubLeaderMembership(club.id, leaderId);
  revalidatePath("/clubs");
  revalidatePath(`/clubs/${club.slug}`);
  revalidatePath("/admin/clubs");
  return club;
}

export async function updateClub(
  id: string,
  data: {
    name: string;
    slug?: string;
    description?: string;
    icon?: string;
    order?: number;
    leaderEmail?: string;
  },
) {
  await requireAdmin(["SUPER_ADMIN", "COMMUNITY_ADMIN", "CONTENT_ADMIN"]);
  const existing = await prisma.club.findUnique({
    where: { id },
    include: { leader: { select: { email: true } } },
  });
  if (!existing) throw new Error("Not found");

  const name = data.name.trim();
  if (!name) throw new Error("동호회 이름을 입력해 주세요.");
  const slug = (data.slug?.trim() || slugifyClub(name) || existing.slug).slice(0, 60);
  const description = data.description?.trim() || null;
  const icon = data.icon?.trim() || null;
  const leaderEmail =
    data.leaderEmail?.trim() || existing.leader?.email || undefined;
  const leaderId = await resolveClubLeaderId(leaderEmail);
  if (!leaderId) throw new Error("그룹장 이메일을 입력해 주세요.");

  const conflict = await prisma.club.findFirst({
    where: { id: { not: id }, OR: [{ name }, { slug }] },
  });
  if (conflict) throw new Error("이미 같은 이름 또는 슬러그의 동호회가 있습니다.");

  if (existing.leaderId && existing.leaderId !== leaderId) {
    await prisma.clubMember.updateMany({
      where: { clubId: id, userId: existing.leaderId, role: "leader" },
      data: { role: "member" },
    });
  }

  const club = await prisma.club.update({
    where: { id },
    data: { name, slug, description, icon, leaderId },
  });
  await ensureClubLeaderMembership(club.id, leaderId);
  revalidatePath("/clubs");
  revalidatePath(`/clubs/${club.slug}`);
  revalidatePath("/admin/clubs");
  return club;
}

export async function deleteClub(id: string) {
  try {
    await requireAdmin(["SUPER_ADMIN", "COMMUNITY_ADMIN", "CONTENT_ADMIN"]);
    const existing = await prisma.club.findUnique({ where: { id } });
    if (!existing) return { error: "동호회를 찾을 수 없습니다." };

    // Members/notices cascade via Prisma relations — admin delete is intentional.
    await prisma.club.delete({ where: { id } });
    revalidatePath("/clubs");
    revalidatePath(`/clubs/${existing.slug}`);
    revalidatePath("/admin/clubs");
    return {};
  } catch (err) {
    const message =
      err instanceof Error && err.message === "Unauthorized"
        ? "권한이 없습니다."
        : "동호회 삭제에 실패했습니다.";
    return { error: message };
  }
}

export async function approveClubRequest(id: string) {
  await requireAdmin(["SUPER_ADMIN", "COMMUNITY_ADMIN", "CONTENT_ADMIN"]);
  const request = await prisma.clubRequest.findUnique({ where: { id } });
  if (!request) throw new Error("요청을 찾을 수 없습니다.");
  if (request.status !== "PENDING") throw new Error("이미 처리된 요청입니다.");

  const name = request.name.trim();
  const slug = slugifyClub(name).slice(0, 60);
  const existing = await prisma.club.findFirst({
    where: { OR: [{ name }, { slug }] },
  });
  if (existing) throw new Error("이미 같은 이름 또는 슬러그의 동호회가 있습니다.");

  const club = await prisma.club.create({
    data: {
      name,
      slug,
      description: request.description,
      leaderId: request.userId,
    },
  });
  await prisma.clubMember.upsert({
    where: { clubId_userId: { clubId: club.id, userId: request.userId } },
    update: { role: "leader", status: "APPROVED" },
    create: {
      clubId: club.id,
      userId: request.userId,
      role: "leader",
      status: "APPROVED",
    },
  });
  await prisma.clubRequest.update({
    where: { id },
    data: { status: "APPROVED", reviewedAt: new Date() },
  });
  revalidatePath("/clubs");
  revalidatePath(`/clubs/${club.slug}`);
  revalidatePath(`/clubs/${club.slug}/members`);
  revalidatePath(`/clubs/${club.slug}/notices`);
  revalidatePath("/admin/clubs");
  revalidatePath("/admin/club-requests");
}

export async function rejectClubRequest(id: string) {
  await requireAdmin(["SUPER_ADMIN", "COMMUNITY_ADMIN", "CONTENT_ADMIN"]);
  const request = await prisma.clubRequest.findUnique({ where: { id } });
  if (!request) throw new Error("요청을 찾을 수 없습니다.");
  if (request.status !== "PENDING") throw new Error("이미 처리된 요청입니다.");

  await prisma.clubRequest.update({
    where: { id },
    data: { status: "REJECTED", reviewedAt: new Date() },
  });
  revalidatePath("/admin/club-requests");
}

function parseOptionalFloat(value?: string) {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
}

export async function createBusinessCategory(data: {
  name: string;
  nameEn?: string;
  slug?: string;
  order?: number;
}) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN", "COMMUNITY_ADMIN"]);
  const name = data.name.trim();
  if (!name) throw new Error("업종 이름을 입력해 주세요.");
  const slug = (data.slug?.trim() || slugifyTaxonomy(name) || `biz-${Date.now()}`).slice(0, 60);
  const nameEn = data.nameEn?.trim() || null;
  const order = Number.isFinite(data.order) ? Number(data.order) : 0;

  const existing = await prisma.businessCategory.findFirst({
    where: { OR: [{ name }, { slug }] },
  });
  if (existing) throw new Error("이미 같은 이름 또는 슬러그의 업종이 있습니다.");

  const category = await prisma.businessCategory.create({
    data: { name, nameEn, slug, order },
  });
  revalidatePath("/business");
  revalidatePath("/admin/businesses");
  revalidatePath("/admin/businesses/categories");
  return category;
}

export async function updateBusinessCategory(
  id: string,
  data: { name: string; nameEn?: string; slug?: string; order?: number },
) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN", "COMMUNITY_ADMIN"]);
  const existing = await prisma.businessCategory.findUnique({ where: { id } });
  if (!existing) throw new Error("Not found");

  const name = data.name.trim();
  if (!name) throw new Error("업종 이름을 입력해 주세요.");
  const slug = (data.slug?.trim() || slugifyTaxonomy(name) || existing.slug).slice(0, 60);
  const nameEn = data.nameEn?.trim() || null;
  const order = Number.isFinite(data.order) ? Number(data.order) : existing.order;

  const conflict = await prisma.businessCategory.findFirst({
    where: { id: { not: id }, OR: [{ name }, { slug }] },
  });
  if (conflict) throw new Error("이미 같은 이름 또는 슬러그의 업종이 있습니다.");

  const category = await prisma.businessCategory.update({
    where: { id },
    data: { name, nameEn, slug, order },
  });


  revalidatePath("/business");
  revalidatePath("/admin/businesses");
  revalidatePath("/admin/businesses/categories");
  return category;
}

export async function deleteBusinessCategory(id: string) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN", "COMMUNITY_ADMIN"]);
  const existing = await prisma.businessCategory.findUnique({ where: { id } });
  if (!existing) throw new Error("Not found");

  const businessCount = await prisma.business.count({
    where: { category: existing.name },
  });
  if (businessCount > 0) {
    throw new Error(`이 업종에 기업 ${businessCount}곳이 있어 삭제할 수 없습니다.`);
  }

  await prisma.businessCategory.delete({ where: { id } });
  revalidatePath("/business");
  revalidatePath("/admin/businesses");
  revalidatePath("/admin/businesses/categories");
}

type BusinessInput = {
  name: string;
  nameEn?: string;
  category: string;
  products?: string;
  region: string;
  address: string;
  phone?: string;
  website?: string;
  parentCompany?: string;
  ceoName?: string;
  ceoTitle?: string;
  contactName?: string;
  contactTitle?: string;
  contactPhone?: string;
  contactEmail?: string;
  mapsUrl?: string;
  lat?: string;
  lng?: string;
  description?: string;
  hideParentCompany?: boolean;
  hideCeo?: boolean;
  hideContactPerson?: boolean;
  hideContactPhone?: boolean;
  hideContactEmail?: boolean;
  hideWebsite?: boolean;
  hideAddress?: boolean;
  hideMapsUrl?: boolean;
};

function normalizeBusinessMapsUrl(value?: string) {
  const trimmed = value?.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  return `https://${trimmed}`;
}

async function prepareBusinessData(data: BusinessInput) {
  const name = data.name.trim();
  const category = data.category.trim();
  const region = data.region.trim() || "Chennai";
  const address = data.address.trim();
  if (!name || !category || !address) {
    throw new Error("한글 법인명, 업태, 주소를 입력해 주세요.");
  }
  const contactPhone = data.contactPhone?.trim() || data.phone?.trim() || null;
  const mapsUrl = normalizeBusinessMapsUrl(data.mapsUrl);
  let lat = parseOptionalFloat(data.lat);
  let lng = parseOptionalFloat(data.lng);
  if ((lat == null || lng == null) && mapsUrl) {
    const coords = await resolveMapsUrlCoords(mapsUrl);
    lat = coords?.lat ?? null;
    lng = coords?.lng ?? null;
  }
  return {
    name,
    nameEn: data.nameEn?.trim() || null,
    category,
    products: data.products?.trim() || null,
    region,
    address,
    parentCompany: data.parentCompany?.trim() || null,
    ceoName: data.ceoName?.trim() || null,
    ceoTitle: data.ceoTitle?.trim() || null,
    contactName: data.contactName?.trim() || null,
    contactTitle: data.contactTitle?.trim() || null,
    contactPhone,
    contactEmail: data.contactEmail?.trim() || null,
    phone: contactPhone,
    website: data.website?.trim().replace(/^https?:\/\//, "") || null,
    mapsUrl,
    lat,
    lng,
    description: data.description?.trim() || data.products?.trim() || null,
    // The admin form omits visibility fields. Prisma skips undefined on update
    // and uses the schema defaults on create. An explicit false still applies.
    hideParentCompany: data.hideParentCompany,
    hideCeo: data.hideCeo,
    hideContactPerson: data.hideContactPerson,
    hideContactPhone: data.hideContactPhone,
    hideContactEmail: data.hideContactEmail,
    hideWebsite: data.hideWebsite,
    hideAddress: data.hideAddress,
    hideMapsUrl: data.hideMapsUrl,
  };
}

export async function createBusiness(data: BusinessInput) {
  const session = await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN", "COMMUNITY_ADMIN"]);
  const prepared = await prepareBusinessData(data);

  const business = await prisma.business.create({
    data: {
      ...prepared,
      ownerId: session.user.id,
    },
  });
  revalidatePath("/business");
  revalidatePath("/");
  revalidatePath("/admin/businesses");
  return business;
}

export async function updateBusiness(id: string, data: BusinessInput) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN", "COMMUNITY_ADMIN"]);
  const existing = await prisma.business.findUnique({ where: { id } });
  if (!existing) throw new Error("Not found");

  const prepared = await prepareBusinessData(data);
  const business = await prisma.business.update({
    where: { id },
    data: prepared,
  });
  revalidatePath("/business");
  revalidatePath(`/business/${id}`);
  revalidatePath("/");
  revalidatePath("/admin/businesses");
  return business;
}

export async function deleteBusiness(id: string) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN", "COMMUNITY_ADMIN"]);
  const existing = await prisma.business.findUnique({ where: { id } });
  if (!existing) throw new Error("Not found");
  await prisma.business.delete({ where: { id } });
  revalidatePath("/business");
  revalidatePath("/");
  revalidatePath("/admin/businesses");
}

export type BusinessBulkRow = {
  name: string;
  category: string;
  region: string;
  address: string;
  phone?: string;
  website?: string;
  lat?: string;
  lng?: string;
  description?: string;
};

export async function createBusinessesBulk(rows: BusinessBulkRow[]) {
  const session = await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN", "COMMUNITY_ADMIN"]);
  if (!Array.isArray(rows) || rows.length === 0) {
    throw new Error("등록할 기업이 없습니다.");
  }
  if (rows.length > 500) {
    throw new Error("한 번에 최대 500곳까지 등록할 수 있습니다.");
  }

  const prepared: {
    name: string;
    category: string;
    region: string;
    address: string;
    phone: string | null;
    website: string | null;
    lat: number | null;
    lng: number | null;
    description: string | null;
    ownerId: string;
  }[] = [];
  const errors: string[] = [];
  const seen = new Set<string>();

  const registeredCategories = new Set((await prisma.businessCategory.findMany({
    select: { name: true },
  })).map(({ name }) => name));

  rows.forEach((row, index) => {
    const line = index + 2; // header + 1-based
    const name = String(row.name ?? "").trim();
    const category = String(row.category ?? "").trim();
    const region = String(row.region ?? "").trim();
    const address = String(row.address ?? "").trim();
    if (!name || !category || !region || !address) {
      errors.push(`${line}행: 기업명·업종·지역·주소는 필수입니다.`);
      return;
    }
    if (!registeredCategories.has(category)) {
      errors.push(`${line}행: 등록되지 않은 업종입니다. (${category})`);
      return;
    }
    const key = `${name.toLowerCase()}|${address.toLowerCase()}`;
    if (seen.has(key)) {
      errors.push(`${line}행: 파일 안에 같은 기업명·주소가 중복됩니다.`);
      return;
    }
    seen.add(key);
    prepared.push({
      name,
      category,
      region,
      address,
      phone: String(row.phone ?? "").trim() || null,
      website: String(row.website ?? "").trim().replace(/^https?:\/\//, "") || null,
      lat: parseOptionalFloat(row.lat),
      lng: parseOptionalFloat(row.lng),
      description: String(row.description ?? "").trim() || null,
      ownerId: session.user.id,
    });
  });

  if (prepared.length === 0) {
    throw new Error(errors[0] || "유효한 행이 없습니다.");
  }

  const existing = await prisma.business.findMany({
    where: {
      OR: prepared.map((p) => ({ name: p.name, address: p.address })),
    },
    select: { name: true, address: true },
  });
  const existingKeys = new Set(
    existing.map((e) => `${e.name.toLowerCase()}|${e.address.toLowerCase()}`),
  );

  const toCreate = prepared.filter((p) => {
    const key = `${p.name.toLowerCase()}|${p.address.toLowerCase()}`;
    if (existingKeys.has(key)) {
      errors.push(`건너뜀: 이미 등록된 「${p.name}」`);
      return false;
    }
    return true;
  });

  if (toCreate.length > 0) {
    await prisma.business.createMany({ data: toCreate });
  }

  revalidatePath("/business");
  revalidatePath("/");
  revalidatePath("/admin/businesses");

  return {
    created: toCreate.length,
    skipped: prepared.length - toCreate.length,
    errors: errors.slice(0, 20),
  };
}

export async function deletePost(postId: string) {
  await requireAdmin(["SUPER_ADMIN", "COMMUNITY_ADMIN"]);
  await prisma.post.delete({ where: { id: postId } });
  revalidatePath("/community");
  revalidatePath("/admin/posts");
  revalidatePath(`/admin/posts/${postId}`);
}

export async function uploadMagazinePart(id: string, size: number, offset: number, data: FormData) {
  const session = await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  const part = data.get("part");
  if (!(part instanceof File)) return "PDF 파일을 선택해 주세요.";
  try {
    await appendMagazinePart(session.user.id, id, size, offset, part);
    return null;
  } catch {
    return "PDF 전송이 중단되었습니다. 파일을 확인하고 다시 시도해 주세요.";
  }
}

export async function createMagazineIssue(formData: FormData) {
  return saveMagazineIssue(formData);
}

export async function updateMagazineIssue(id: string, formData: FormData) {
  if (!id) throw new Error("한인회보를 찾을 수 없습니다.");
  return saveMagazineIssue(formData, id);
}

async function saveMagazineIssue(formData: FormData, id?: string) {
  const session = await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);

  const current = id ? await prisma.magazineIssue.findUnique({ where: { id } }) : null;
  if (id && !current) return { error: "한인회보를 찾을 수 없습니다." };
  const volume = Number(formData.get("volume"));
  const publishedAt = String(formData.get("publishedAt") ?? "").trim();
  const title = String(formData.get("title") ?? current?.title ?? "").trim() || magazineMeta.nameKo;
  const subtitle = String(formData.get("subtitle") ?? current?.subtitle ?? "재인도 첸나이 한인회보").trim();
  // An explicit empty note must not restore the bundled issue's default text.
  const editorNote = formData.has("editorNote")
    ? String(formData.get("editorNote")).trim()
    : current?.editorNote ?? null;
  const documentFile = formData.get("pdf");
  const coverFile = formData.get("cover");
  const coverUrlInput = String(formData.get("coverUrl") ?? current?.coverImage ?? "").trim();

  if (!Number.isInteger(volume) || volume < 1 || volume > 2147483647) {
    return { error: "호수는 1 이상의 정수로 입력해 주세요." };
  }
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(publishedAt)) {
    return { error: "발행월을 YYYY-MM 형식으로 입력해 주세요." };
  }
  const stagedPdf = formData.has("pdfId");
  if (!current && !stagedPdf && !(documentFile instanceof File)) {
    return { error: "PDF 파일을 선택해 주세요." };
  }
  if (coverFile instanceof File && coverFile.size > 0) {
    const message = magazineCoverError(coverFile);
    if (message) return { error: message };
  } else if (formData.has("coverUrl") && coverUrlInput && !/^(?:\/(?![\/\\])|https?:\/\/)/i.test(coverUrlInput)) {
    return { error: "표지 이미지 URL을 확인해 주세요." };
  }

  const slug = current?.volume === volume ? current.slug : `vol-${volume}`;
  const duplicate = await prisma.magazineIssue.findFirst({
    where: { OR: [{ volume }, { slug }], ...(id ? { id: { not: id } } : {}) },
    select: { id: true },
  });
  if (duplicate) {
    return { error: `Vol.${volume}은(는) 이미 등록되어 있습니다.` };
  }

  const { uploadMagazineFile } = await import("@/lib/s3");
  let pdfUrl = current?.pdfUrl;
  if (stagedPdf) {
    pdfUrl = await finishMagazinePdf(session.user.id, formData);
  } else if (documentFile instanceof File) {
    if (documentFile.type !== "application/pdf" || !documentFile.size || documentFile.size > MAX_PDF_BYTES) {
      return { error: "200MB 이하의 PDF 파일을 선택해 주세요." };
    }
    const bytes = Buffer.from(await documentFile.arrayBuffer());
    if (!bytes.subarray(0, 1024).includes("%PDF-")) return { error: "유효한 PDF 파일을 선택해 주세요." };
    const name = documentFile.name.replace(/\.pdf$/i, "") + ".pdf";
    pdfUrl = await uploadMagazineFile(bytes, name, "application/pdf");
  }
  if (!pdfUrl) return { error: "PDF 파일을 선택해 주세요." };

  let coverImage = current && !formData.has("coverUrl") ? current.coverImage : magazineCoverImage(coverUrlInput);
  if (coverFile instanceof File && coverFile.size > 0) {
    const coverBuffer = Buffer.from(await coverFile.arrayBuffer());
    coverImage = await uploadMagazineFile(coverBuffer, coverFile.name, coverFile.type);
  }

  const data = { slug, volume, title, subtitle, publishedAt, coverImage, pdfUrl, editorNote };
  const issue = current
    ? await prisma.magazineIssue.update({ where: { id: current.id }, data })
    : await prisma.magazineIssue.create({ data: { ...data, published: true } });

  if (current && current.slug !== slug) revalidateMagazine(current.slug);
  revalidateMagazine(slug);
  revalidatePath(`/admin/magazine/${issue.id}`);
  return issue;
}

function revalidateMagazine(slug: string) {
  revalidateHome();
  revalidatePath("/magazine");
  revalidatePath("/admin/magazine");
  revalidatePath(`/magazine/${slug}`);
  revalidatePath(`/magazine/${slug}/read`);
}

export async function toggleMagazinePublished(id: string, published: boolean) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  const issue = await prisma.magazineIssue.update({
    where: { id },
    data: { published },
  });
  revalidateMagazine(issue.slug);
  revalidatePath(`/admin/magazine/${id}`);
  return issue;
}

export async function deleteMagazineIssue(id: string) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  const issue = await prisma.magazineIssue.delete({ where: { id } });
  revalidateMagazine(issue.slug);
  revalidatePath(`/admin/magazine/${id}`);
}

const IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const VIDEO_TYPES = new Set(["video/mp4", "video/webm", "video/quicktime"]);
const MAX_HERO_BYTES = 25 * 1024 * 1024;

const IMAGE_EXT_MIME: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  gif: "image/gif",
};

const VIDEO_EXT_MIME: Record<string, string> = {
  mp4: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
};

function resolveHeroMimeType(file: File, mediaType: "IMAGE" | "VIDEO") {
  if (file.type) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  const map = mediaType === "VIDEO" ? VIDEO_EXT_MIME : IMAGE_EXT_MIME;
  return map[ext] ?? "";
}

export async function submitHeroSlide(
  _prev: { error: string | null },
  formData: FormData,
): Promise<{ error: string | null; resetKey?: number }> {
  try {
    await createHeroSlide(formData);
    return { error: null, resetKey: Date.now() };
  } catch (e) {
    return {
      error: e instanceof Error ? e.message : "등록에 실패했습니다.",
    };
  }
}

export async function createHeroSlide(formData: FormData) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);

  const mediaType = String(formData.get("mediaType") ?? "IMAGE").toUpperCase();
  const caption = String(formData.get("caption") ?? "").trim() || null;
  const captionEn = String(formData.get("captionEn") ?? "").trim() || null;
  const link = String(formData.get("link") ?? "").trim() || null;
  const mediaUrlInput = String(formData.get("mediaUrl") ?? "").trim();
  const mediaFile = formData.get("media") as File | null;

  if (mediaType !== "IMAGE" && mediaType !== "VIDEO") {
    throw new Error("미디어 유형은 IMAGE 또는 VIDEO여야 합니다.");
  }

  let mediaUrl = mediaUrlInput;

  if (mediaFile && mediaFile.size > 0) {
    if (mediaFile.size > MAX_HERO_BYTES) {
      throw new Error("파일 크기는 25MB 이하여야 합니다.");
    }
    const allowed = mediaType === "VIDEO" ? VIDEO_TYPES : IMAGE_TYPES;
    const mimeType = resolveHeroMimeType(mediaFile, mediaType as "IMAGE" | "VIDEO");
    if (!mimeType || !allowed.has(mimeType)) {
      throw new Error(
        mediaType === "VIDEO"
          ? "MP4, WebM, MOV 동영상만 업로드할 수 있습니다."
          : "JPEG, PNG, WebP, GIF 이미지만 업로드할 수 있습니다.",
      );
    }
    const { uploadHeroFile } = await import("@/lib/s3");
    const buffer = Buffer.from(await mediaFile.arrayBuffer());
    mediaUrl = await uploadHeroFile(buffer, mediaFile.name, mimeType);
  }

  if (!mediaUrl) {
    throw new Error("미디어 파일 또는 URL을 입력해 주세요.");
  }

  const maxOrder = await prisma.heroSlide.aggregate({ _max: { order: true } });
  const order = (maxOrder._max.order ?? -1) + 1;

  const slide = await prisma.heroSlide.create({
    data: { mediaType, mediaUrl, caption, captionEn, link, order, active: true },
  });

  revalidatePath("/");
  revalidatePath("/admin/hero");
  return slide;
}

export async function toggleHeroSlideActive(id: string, active: boolean) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  await prisma.heroSlide.update({ where: { id }, data: { active } });
  revalidatePath("/");
  revalidatePath("/admin/hero");
}

export async function deleteHeroSlide(id: string) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  await prisma.heroSlide.delete({ where: { id } });
  revalidatePath("/");
  revalidatePath("/admin/hero");
}

export async function moveHeroSlide(id: string, direction: "up" | "down") {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);

  const slides = await prisma.heroSlide.findMany({ orderBy: { order: "asc" } });
  const index = slides.findIndex((s) => s.id === id);
  if (index === -1) return;

  const swapIndex = direction === "up" ? index - 1 : index + 1;
  if (swapIndex < 0 || swapIndex >= slides.length) return;

  const current = slides[index]!;
  const target = slides[swapIndex]!;

  await prisma.$transaction([
    prisma.heroSlide.update({
      where: { id: current.id },
      data: { order: target.order },
    }),
    prisma.heroSlide.update({
      where: { id: target.id },
      data: { order: current.order },
    }),
  ]);

  revalidatePath("/");
  revalidatePath("/admin/hero");
}

export async function deleteEvent(id: string) {
  await requireAdmin(["SUPER_ADMIN", "EVENT_ADMIN"]);
  await prisma.event.delete({ where: { id } });
  revalidatePath("/events");
  revalidateHome();
  revalidatePath("/admin/events");
  revalidatePath(`/admin/events/${id}`);
  revalidatePath(`/events/${id}`);
}

export async function deleteGuide(id: string) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  await prisma.guide.delete({ where: { id } });
  revalidatePath("/guide");
  revalidatePath("/admin/guides");
  revalidatePath(`/admin/guides/${id}`);
}

export async function toggleBannerActive(id: string, active: boolean) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  await prisma.banner.update({ where: { id }, data: { active } });
  revalidatePath("/admin/banners");
}

export async function deleteBanner(id: string) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  await prisma.banner.delete({ where: { id } });
  revalidatePath("/admin/banners");
  revalidatePath(`/admin/banners/${id}`);
}

export async function uploadGalleryVideoPart(
  id: string, ext: "mp4" | "webm" | "mov", size: number, offset: number, data: FormData,
) {
  const session = await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  const part = data.get("part");
  if (!(part instanceof File) || (ext !== "mp4" && ext !== "mov" && ext !== "webm")) {
    return "MP4, WebM 또는 MOV 파일을 선택해 주세요.";
  }
  try {
    await appendUploadPart({ scope: `gallery-${ext}`, adminId: session.user.id, id, size }, offset, part, (header) => {
      if (header.length < 12) return false;
      if (ext === "webm") return header.readUInt32BE(0) === 0x1a45dfa3 && header.includes("webm");
      return header.toString("latin1", 4, 8) === "ftyp" &&
        /^(isom|iso\d|mp4[12]|avc1|qt  |M4V |MSNV|dash|3gp\w|F4V |XAVC)$/i.test(header.toString("latin1", 8, 12));
    });
    return null;
  } catch {
    return "동영상 전송에 실패했습니다. 파일 형식과 크기(최대 200MB)를 확인하고 다시 시도해 주세요.";
  }
}

async function storeGalleryMedia(adminId: string, entries: FormDataEntryValue[]) {
  const files = entries.filter((entry): entry is File => entry instanceof File);
  const error = galleryImageError(files);
  if (error) throw new Error(error);
  if (galleryBytes(files) > MAX_GALLERY_BYTES) throw new Error("사진 합계가 25MB를 초과했습니다.");
  const { uploadGalleryFile, storeGalleryVideo } = await import("@/lib/s3");
  const sources: string[] = [];
  for (const entry of entries) {
    if (entry instanceof File) {
      sources.push(await uploadGalleryFile(Buffer.from(await entry.arrayBuffer()), entry.type));
      continue;
    }
    const [id, ext, bytes, ...extra] = entry.split(":");
    if (extra.length || (ext !== "mp4" && ext !== "mov" && ext !== "webm")) {
      throw new Error("동영상 업로드 정보를 확인해 주세요.");
    }
    const size = Number(bytes);
    sources.push(await finishUpload({ scope: `gallery-${ext}`, adminId, id, size },
      (source) => storeGalleryVideo(source, size, ext)));
  }
  return sources;
}

function parseAlbumDate(value: string) {
  const day = new Date(value);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000") ||
      !Number.isFinite(day.getTime()) || day.toISOString().slice(0, 10) !== value) {
    throw new Error("앨범 날짜를 확인해 주세요.");
  }
  return day;
}

export async function createGalleryAlbum(formData: FormData) {
  const session = await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);

  const { slugifyGallery } = await import("@/lib/gallery-data");
  const title = String(formData.get("title") ?? "").trim();
  const titleEn = String(formData.get("titleEn") ?? "").trim();
  const rawSlug = String(formData.get("slug") ?? "").trim();
  const category = String(formData.get("category") ?? "ickoa").trim();
  const coverUrl = String(formData.get("coverUrl") ?? "").trim();
  const photos = formData.getAll("photos");
  const albumDate = formData.has("albumDate") ? parseAlbumDate(String(formData.get("albumDate"))) : undefined;
  const coverFile = formData.get("cover");

  if (!title) throw new Error("제목을 입력해 주세요.");

  const baseSlug = slugifyGallery(rawSlug || titleEn || title);
  let slug = baseSlug;
  let n = 2;
  for (;;) {
    const clash = await prisma.galleryAlbum.findUnique({ where: { slug }, select: { id: true } });
    if (!clash) break;
    slug = `${baseSlug}-${n++}`;
  }

  const sources = await storeGalleryMedia(session.user.id, photos);
  let cover = sources[0] || coverUrl;
  if (!sources.length && coverFile instanceof File && coverFile.size) {
    [cover] = await storeGalleryMedia(session.user.id, [coverFile]);
  }
  if (!cover) throw new Error("사진이나 동영상을 추가하거나 표지 URL을 입력해 주세요.");

  const maxOrder = await prisma.galleryAlbum.aggregate({ _max: { order: true } });

  const album = await prisma.galleryAlbum.create({
    data: {
      slug,
      title,
      titleEn: titleEn || title,
      cover,
      category,
      albumDate,
      photos: { create: sources.map((src, order) => ({ src, order })) },
      order: (maxOrder._max.order ?? -1) + 1,
    },
  });

  revalidateGallery(album.id, album.slug);
  return album;
}

export async function updateGalleryAlbum(
  id: string,
  data: {
    title: string;
    albumDate?: string;
    titleEn?: string;
    slug?: string;
    description?: string;
    descriptionEn?: string;
    category?: string;
  },
) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);

  const { slugifyGallery, isSafeGallerySlug } = await import("@/lib/gallery-data");
  const title = data.title.trim();
  if (!title) throw new Error("제목을 입력해 주세요.");

  const existing = await prisma.galleryAlbum.findUnique({ where: { id } });
  if (!existing) throw new Error("앨범을 찾을 수 없습니다.");

  const titleEn = (data.titleEn ?? "").trim() || title;
  const description = (data.description ?? "").trim();
  const descriptionEn = (data.descriptionEn ?? "").trim();
  const category = (data.category ?? existing.category).trim() || existing.category;

  let slug = existing.slug;
  const rawSlug = (data.slug ?? "").trim();
  if (rawSlug) {
    const next = slugifyGallery(rawSlug);
    if (!isSafeGallerySlug(next)) throw new Error("슬러그는 영문·숫자·하이픈만 사용할 수 있습니다.");
    if (next !== existing.slug) {
      const clash = await prisma.galleryAlbum.findFirst({
        where: { slug: next, NOT: { id } },
        select: { id: true },
      });
      if (clash) throw new Error("이미 사용 중인 슬러그입니다.");
      slug = next;
    }
  } else if (!isSafeGallerySlug(existing.slug)) {
    slug = slugifyGallery(titleEn || title);
  }

  const album = await prisma.galleryAlbum.update({
    where: { id },
    data: {
      title, titleEn, slug, description, descriptionEn, category,
      albumDate: data.albumDate === undefined ? undefined : parseAlbumDate(data.albumDate),
    },
  });

  revalidateGallery(album.id, album.slug);
  if (existing.slug !== album.slug) revalidateGallery(album.id, existing.slug);
  return album;
}

export async function addGalleryPhoto(formData: FormData) {
  const session = await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);

  const albumId = String(formData.get("albumId") ?? "");
  const caption = String(formData.get("caption") ?? "").trim();
  const photoUrl = String(formData.get("photoUrl") ?? "").trim();

  const files = [...formData.getAll("photos"), ...formData.getAll("photo")];

  if (files.length === 0 && !photoUrl) {
    throw new Error("사진이나 동영상 또는 URL을 입력해 주세요.");
  }
  const album = await prisma.galleryAlbum.findUnique({ where: { id: albumId } });
  if (!album) throw new Error("앨범을 찾을 수 없습니다.");

  const sources = files.length ? await storeGalleryMedia(session.user.id, files) : [photoUrl];
  const maxOrder = await prisma.galleryPhoto.aggregate({
    where: { albumId },
    _max: { order: true },
  });
  const nextOrder = (maxOrder._max.order ?? -1) + 1;
  await prisma.galleryPhoto.createMany({
    data: sources.map((src, index) => ({ albumId, src, caption, order: nextOrder + index })),
  });

  const { ensureSafeGallerySlug } = await import("@/lib/gallery-data");
  const repaired = await ensureSafeGallerySlug(albumId);

  revalidateGallery(albumId, repaired?.slug ?? album.slug);
  return { count: sources.length };
}

export async function deleteGalleryAlbum(id: string) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  const album = await prisma.galleryAlbum.findUnique({ where: { id }, select: { slug: true } });
  await prisma.galleryAlbum.delete({ where: { id } });
  revalidateGallery(id, album?.slug);
}

export async function deleteGalleryPhoto(id: string) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  const photo = await prisma.$transaction(async (tx) => {
    const deleted = await tx.galleryPhoto.delete({
      where: { id },
      select: { albumId: true, src: true, album: { select: { slug: true } } },
    });
    // An empty cover lets mapAlbum use the first remaining photo or the default image.
    await tx.galleryAlbum.updateMany({
      where: { id: deleted.albumId, cover: deleted.src },
      data: { cover: "" },
    });
    return deleted;
  });
  revalidateGallery(photo.albumId, photo.album.slug);
}

export async function toggleGalleryAlbumPublished(id: string, published: boolean) {
  await requireAdmin(["SUPER_ADMIN", "CONTENT_ADMIN"]);
  const { ensureSafeGallerySlug } = await import("@/lib/gallery-data");
  const repaired = await ensureSafeGallerySlug(id);
  await prisma.galleryAlbum.update({ where: { id }, data: { published } });
  revalidateGallery(id, repaired?.slug);
}

function revalidateGallery(albumId?: string, slug?: string) {
  revalidatePath("/gallery");
  revalidateHome();
  revalidatePath("/admin/gallery");
  if (albumId) {
    revalidatePath(`/admin/gallery/${albumId}`);
    revalidatePath(`/gallery/${albumId}`);
  }
  if (slug) revalidatePath(`/gallery/${slug}`);
}
