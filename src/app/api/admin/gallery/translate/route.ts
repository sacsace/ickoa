import { translateAlbumTitle } from "@/lib/album-translation";
import { auth } from "@/lib/auth";
import { adminHasRole } from "@/lib/session-kind";

export async function POST(request: Request) {
  if (!adminHasRole(await auth(), ["SUPER_ADMIN", "CONTENT_ADMIN"])) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const data = await request.json().catch(() => null);
  const title = typeof data?.title === "string" ? data.title.trim() : "";
  if (!title || title.length > 300) {
    return Response.json({ error: "앨범 제목은 1~300자로 입력해 주세요." }, { status: 400 });
  }
  try {
    return Response.json({ titleEn: await translateAlbumTitle(title) });
  } catch {
    return Response.json({ error: "제목을 번역하지 못했습니다." }, { status: 503 });
  }
}
