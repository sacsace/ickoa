import { randomUUID } from "node:crypto";
import { Parser } from "htmlparser2";
import sharp from "sharp";
import { fetchNewsResource } from "./news-fetch";
import { uploadFile } from "./s3";

function decodePage(bytes: Buffer, type: string) {
  const charset = /charset\s*=\s*["']?([\w-]+)/i;
  const encoding = type.match(charset)?.[1] ?? bytes.toString("latin1", 0, 4096).match(charset)?.[1];
  try {
    return new TextDecoder(encoding).decode(bytes);
  } catch {
    return bytes.toString("utf8");
  }
}

function excerpt(text: string, limit: number) {
  const clean = text.replace(/\s+/g, " ").trim();
  return clean.length > limit ? clean.slice(0, limit).trimEnd() + "…" : clean;
}

/** Extract plain text only. Never insert markup from the source page into the editor. */
export function articleMetadata(html: string) {
  const meta = new Map<string, string>();
  const fallback = new Map<string, string>();
  let capture = "";
  let inArticle = false;
  let skip = false;
  const parser = new Parser({
    onopentag(name, attrs) {
      if (name === "meta") {
        const key = (attrs.property || attrs.name || "").toLowerCase();
        const value = attrs.content?.trim();
        if (value && !meta.has(key)) meta.set(key, value);
      }
      if (name === "article") inArticle = true;
      if (name === "script" || name === "style") skip = true;
      if (name === "title" || name === "h1" || (name === "p" && inArticle)) {
        if (!fallback.get(name)?.trim()) capture = name;
      }
    },
    ontext(text) {
      if (!capture || skip) return;
      const current = fallback.get(capture) ?? "";
      if (current.length < 1000) fallback.set(capture, current + text);
    },
    onclosetag(name) {
      if (name === capture) capture = "";
      if (name === "article") inArticle = false;
      if (name === "script" || name === "style") skip = false;
    },
  });
  parser.end(html);
  const title = excerpt(meta.get("og:title") || meta.get("twitter:title") ||
    fallback.get("title") || fallback.get("h1") || "", 250);
  const summary = excerpt(meta.get("og:description") || meta.get("twitter:description") ||
    meta.get("description") || fallback.get("p") || "", 400);
  const image = meta.get("og:image:secure_url") || meta.get("og:image") || meta.get("og:image:url") ||
    meta.get("twitter:image") || meta.get("twitter:image:src");
  const escaped = summary.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
  return { title, content: escaped ? `<p>${escaped}</p>` : "", image };
}

const previewPrefix = "data:image/webp;base64,";

async function coverPreview(src: string, base: string) {
  const { bytes } = await fetchNewsResource(new URL(src, base).href, "image");
  const photo = sharp(bytes, { limitInputPixels: 24_000_000 });
  const { format } = await photo.metadata();
  if (!["jpeg", "png", "webp", "gif", "heif"].includes(format)) return "";
  const cover = await photo.autoOrient()
    .resize(1200, 900, { fit: "inside", withoutEnlargement: true })
    .webp({ quality: 88 }).toBuffer();
  return cover.length <= 1024 * 1024 ? previewPrefix + cover.toString("base64") : "";
}

export async function importNewsArticle(source: string) {
  const page = await fetchNewsResource(source, "article");
  const { title, content, image } = articleMetadata(decodePage(page.bytes, page.type));
  if (!title && !content) throw new Error("Missing article metadata");
  // A missing or blocked image should never prevent posting the article.
  const preview = image ? await coverPreview(image, page.url).catch(() => "") : "";
  return { title, content, image: preview };
}

/** A preview is untrusted when it comes back from the editor. Store it only on save. */
export async function storeNewsCover(image: string) {
  if (!image.startsWith(previewPrefix)) return image;
  if (image.length > 1_500_000) throw new Error("대표 이미지가 너무 큽니다.");
  const bytes = Buffer.from(image.slice(previewPrefix.length), "base64");
  if (bytes.toString("ascii", 8, 12) !== "WEBP") throw new Error("대표 이미지를 확인해 주세요.");
  const photo = sharp(bytes, { limitInputPixels: 1200 * 900 });
  const cover = await photo.webp({ quality: 82 }).toBuffer();
  return uploadFile(cover, `news-${randomUUID()}.webp`, "image/webp");
}
