import { createReadStream } from "node:fs";
import { stat } from "node:fs/promises";
import path from "node:path";
import { Readable } from "node:stream";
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

// PDF.js can request just the bytes needed for the cover or the current page.
function byteRange(header: string | null, size: number) {
  const match = header?.match(/^bytes=(\d*)-(\d*)$/i);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return { start, end };
}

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

    const range = byteRange(request.headers.get("range"), info.size);
    const headers = new Headers({
      "Content-Type": type,
      "X-Content-Type-Options": "nosniff",
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=86400",
    });
    if (range) {
      if (range.start > range.end) {
        headers.set("Content-Range", `bytes */${info.size}`);
        return new Response(null, { status: 416, headers });
      }
      headers.set("Content-Range", `bytes ${range.start}-${range.end}/${info.size}`);
    }
    headers.set("Content-Length", String(range ? range.end - range.start + 1 : info.size));
    const body = request.method === "HEAD" ? null :
      Readable.toWeb(createReadStream(target, range ?? {})) as ReadableStream<Uint8Array>;
    return new Response(body, { status: range ? 206 : 200, headers });
  }
  return new Response(null, { status: 404 });
}
