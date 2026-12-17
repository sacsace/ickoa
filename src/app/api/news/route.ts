import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { HOME_CACHE_TAG } from "@/lib/home-cache";
import { invalidNewsSource, parseNewsSource } from "@/lib/news-source";
import { newsDateOrder } from "@/lib/news-type";
import { applyNoticeDate as applyRegistrationDate } from "@/lib/notice-date";
import { prisma } from "@/lib/prisma";
import { adminHasRole } from "@/lib/session-kind";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category");
  const region = searchParams.get("region");

  const news = await prisma.news.findMany({
    where: {
      published: true,
      ...(category ? { category } : {}),
      ...(region ? { region } : {}),
    },
    orderBy: newsDateOrder,
  });

  return NextResponse.json(news);
}

export async function POST(request: Request) {
  const session = await auth();
  if (!adminHasRole(session, ["SUPER_ADMIN", "CONTENT_ADMIN"])) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { newsDate, ...body } = await request.json();
  try {
    body.sourceUrl = parseNewsSource(body.sourceUrl);
  } catch {
    return NextResponse.json({ error: invalidNewsSource }, { status: 400 });
  }
  if (newsDate !== undefined) {
    try {
      body.createdAt = applyRegistrationDate(newsDate);
    } catch {
      return NextResponse.json({ error: "기사 날짜를 확인해 주세요." }, { status: 400 });
    }
  }
  const news = await prisma.news.create({ data: body });
  revalidateTag(HOME_CACHE_TAG, { expire: 0 });
  return NextResponse.json(news, { status: 201 });
}
