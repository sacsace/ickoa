import { auth } from "@/lib/auth";
import { getMagazineCover } from "@/lib/magazine-cover";
import { getMagazineIssue } from "@/lib/magazine-data";
import { prisma } from "@/lib/prisma";
import { getAdminUser } from "@/lib/session-kind";

export async function GET(request: Request, { params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const issue = await getMagazineIssue(slug);
  let pdfUrl = issue?.pdfUrl;
  if (!issue) {
    const admin = getAdminUser(await auth());
    if (admin && ["SUPER_ADMIN", "CONTENT_ADMIN"].includes(admin.role)) {
      pdfUrl = (await prisma.magazineIssue.findUnique({
        where: { slug }, select: { pdfUrl: true },
      }))?.pdfUrl;
    }
  }
  // Only render the stored file. The query string invalidates old image URLs on replacement.
  if (!pdfUrl || new URL(request.url).searchParams.get("v") !== pdfUrl) {
    return new Response(null, { status: 404 });
  }
  const cover = await getMagazineCover(pdfUrl);
  if (!cover) return new Response(null, { status: 404, headers: { "Cache-Control": "private, max-age=60" } });
  return new Response(new Uint8Array(cover), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": issue ? "public, max-age=3600" : "private, no-store",
    },
  });
}
