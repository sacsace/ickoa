import { createReadStream } from "node:fs";
import { Readable } from "node:stream";

// PDF covers, page navigation and video seeking can all request partial content.
function byteRange(header: string | null, size: number) {
  const match = header?.match(/^bytes=(\d*)-(\d*)$/i);
  if (!match || (!match[1] && !match[2])) return null;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  return { start, end };
}

export function streamMediaFile(request: Request, target: string, size: number, type: string) {
  const range = byteRange(request.headers.get("range"), size);
  const headers = new Headers({
    "Content-Type": type,
    "X-Content-Type-Options": "nosniff",
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=86400",
  });
  if (range) {
    if (range.start > range.end) {
      headers.set("Content-Range", `bytes */${size}`);
      return new Response(null, { status: 416, headers });
    }
    headers.set("Content-Range", `bytes ${range.start}-${range.end}/${size}`);
  }
  headers.set("Content-Length", String(range ? range.end - range.start + 1 : size));
  const body = request.method === "HEAD" ? null :
    Readable.toWeb(createReadStream(target, range ?? {})) as ReadableStream<Uint8Array>;
  return new Response(body, { status: range ? 206 : 200, headers });
}
