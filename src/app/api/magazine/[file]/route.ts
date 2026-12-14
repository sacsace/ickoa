import { streamMediaFile } from "@/lib/stream-media-file";
import { stat } from "node:fs/promises";
import path from "node:path";
import { getUploadRootPath } from "@/lib/s3";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const types: Record<string, string> = {
  ".pdf": "application/pdf",
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
};

export async function GET(request: Request, { params }: { params: Promise<{ file: string }> }) {
  const { file } = await params;
  const type = types[path.extname(file).toLowerCase()];
  if (!type || !/^[\w.-]+$/.test(file)) return new Response(null, { status: 404 });

  // Existing URLs work both with a mounted upload volume and bundled public assets.
  const roots = new Set([getUploadRootPath(), "public"]);
  for (const root of roots) {
    const target = path.join(root, "magazine", file);
    const info = await stat(target).catch(() => null);
    if (!info?.isFile() || !info.size) continue;

    return streamMediaFile(request, target, info.size, type);
  }
  return new Response(null, { status: 404 });
}
