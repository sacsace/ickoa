import { auth } from "@/lib/auth";
import { NextResponse } from "next/server";
import { revalidateTag } from "next/cache";
import { HOME_CACHE_TAG } from "@/lib/home-cache";
import { newsDateOrder } from "@/lib/news-type";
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

  const body = await request.json();
  const news = await prisma.news.create({ data: body });
  revalidateTag(HOME_CACHE_TAG, { expire: 0 });
  return NextResponse.json(news, { status: 201 });
}
