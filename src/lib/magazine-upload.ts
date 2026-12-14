import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readdir, rename, stat, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { MAX_PDF_BYTES, PDF_PART_BYTES } from "./magazine-size";
import { storeMagazinePdf } from "./s3";

// Never put partial uploads under public/ or accept a path from the browser.
const directory = path.join(tmpdir(), "ickoa-magazine-parts");

function partPath(adminId: string, id: string, size: number) {
  if (!/^[a-f0-9-]{36}$/i.test(id) || !Number.isSafeInteger(size) || size < 1 || size > MAX_PDF_BYTES) {
    throw new Error("Invalid magazine upload");
  }
  const key = createHash("sha256").update(JSON.stringify([adminId, id, size])).digest("hex");
  return path.join(directory, key + ".part");
}

async function removeAbandonedUploads() {
  const cutoff = Date.now() - 24 * 60 * 60 * 1000;
  for (const name of await readdir(directory)) {
    if (!/^[a-f0-9-]+\.part$/.test(name)) continue;
    const file = path.join(directory, name);
    const info = await stat(file).catch(() => null);
    if (info?.isFile() && info.mtimeMs < cutoff) await unlink(file).catch(() => {});
  }
}

export async function appendMagazinePart(adminId: string, id: string, size: number, offset: number, part: File) {
  const file = partPath(adminId, id, size);
  if (!Number.isSafeInteger(offset) || offset < 0 || offset >= size || offset % PDF_PART_BYTES ||
      part.size !== Math.min(size - offset, PDF_PART_BYTES)) {
    throw new Error("Invalid PDF part size");
  }
  const bytes = Buffer.from(await part.arrayBuffer());
  if (offset === 0) {
    if (!bytes.subarray(0, 1024).includes("%PDF-")) throw new Error("Invalid PDF header");
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await removeAbandonedUploads();
  }
  const handle = await open(file, offset === 0 ? "wx" : "r+", 0o600);
  try {
    if ((await handle.stat()).size !== offset) throw new Error("Unexpected PDF offset");
    const { bytesWritten } = await handle.write(bytes, 0, bytes.length, offset);
    if (bytesWritten !== bytes.length) throw new Error("Incomplete PDF write");
  } finally {
    await handle.close();
  }
}

export async function finishMagazinePdf(adminId: string, form: FormData) {
  const size = Number(form.get("pdfSize"));
  const file = partPath(adminId, String(form.get("pdfId")), size);
  if ((await stat(file)).size !== size) throw new Error("Incomplete PDF");
  // Only one save request can claim a completed file.
  const claimed = path.join(directory, randomUUID() + ".part");
  await rename(file, claimed);
  try {
    return await storeMagazinePdf(claimed, size, String(form.get("pdfName") ?? "issue.pdf"));
  } finally {
    await unlink(claimed).catch(() => {});
  }
}
