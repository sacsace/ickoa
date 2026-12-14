import { createHash, randomUUID } from "node:crypto";
import { mkdir, open, readdir, rename, stat, unlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

import { PART_BYTES, MAX_UPLOAD_BYTES } from "./upload-size";

type Upload = {
  scope: "magazine" | "gallery-mp4" | "gallery-webm" | "gallery-mov";
  adminId: string;
  id: string;
  size: number;
};

// Never put partial uploads under public/ or accept a path from the browser.
const directory = path.join(tmpdir(), "ickoa-upload-parts");

function partPath({ scope, adminId, id, size }: Upload) {
  if (!/^[a-f0-9-]{36}$/i.test(id) || !Number.isSafeInteger(size) || size < 1 || size > MAX_UPLOAD_BYTES) {
    throw new Error("Invalid upload");
  }
  const key = createHash("sha256").update(JSON.stringify([scope, adminId, id, size])).digest("hex");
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

export async function appendUploadPart(
  upload: Upload, offset: number, part: File, validHeader: (bytes: Buffer) => boolean,
) {
  const file = partPath(upload);
  const { size } = upload;
  if (!Number.isSafeInteger(offset) || offset < 0 || offset >= size || offset % PART_BYTES ||
      part.size !== Math.min(size - offset, PART_BYTES)) {
    throw new Error("Invalid part size");
  }
  const bytes = Buffer.from(await part.arrayBuffer());
  if (offset === 0) {
    if (!validHeader(bytes.subarray(0, 1024))) throw new Error("Invalid file header");
    await mkdir(directory, { recursive: true, mode: 0o700 });
    await removeAbandonedUploads();
  }
  const handle = await open(file, offset === 0 ? "wx" : "r+", 0o600);
  try {
    if ((await handle.stat()).size !== offset) throw new Error("Unexpected part offset");
    const { bytesWritten } = await handle.write(bytes, 0, bytes.length, offset);
    if (bytesWritten !== bytes.length) throw new Error("Incomplete part write");
  } finally {
    await handle.close();
  }
}

export async function finishUpload(upload: Upload, store: (source: string) => Promise<string>) {
  const file = partPath(upload);
  if ((await stat(file)).size !== upload.size) throw new Error("Incomplete upload");
  // Only one save request can claim a completed file.
  const claimed = path.join(directory, randomUUID() + ".part");
  await rename(file, claimed);
  try {
    return await store(claimed);
  } finally {
    await unlink(claimed).catch(() => {});
  }
}
