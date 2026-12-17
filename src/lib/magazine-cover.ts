import { execFile } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { chown, copyFile, mkdir, mkdtemp, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";
import { MAX_PDF_BYTES } from "./magazine-size";
import { copyMagazineFromS3, getUploadRootPath } from "./s3";

const run = promisify(execFile);
const pending = new Map<string, Promise<Buffer | null>>();
let queue = Promise.resolve();

async function copyPdf(url: string, input: string) {
  const local = /^\/magazine\/([\w.-]+\.pdf)$/i.exec(url);
  if (!local) return copyMagazineFromS3(url, input, MAX_PDF_BYTES);
  for (const root of new Set([getUploadRootPath(), "public"])) {
    const file = path.join(root, "magazine", local[1]);
    const info = await stat(file).catch(() => null);
    if (info?.isFile() && info.size && info.size <= MAX_PDF_BYTES) return copyFile(file, input);
  }
  throw new Error("Missing magazine PDF");
}

async function renderCover(url: string, source?: string | Buffer) {
  const dir = await mkdtemp(path.join(tmpdir(), "ickoa-cover-"));
  const input = path.join(dir, "issue.pdf");
  try {
    if (typeof source === "string") await copyFile(source, input);
    else if (source) await writeFile(input, source, { mode: 0o600 });
    else await copyPdf(url, input);

    // The Docker process owns the volume. Only the private scratch copy is
    // accessible to the unprivileged document renderer.
    const user = process.getuid?.() === 0 ? { uid: 65534, gid: 65534 } : undefined;
    if (user) {
      await chown(input, user.uid, user.gid);
      await chown(dir, user.uid, user.gid);
    }
    const { stdout } = await run(process.env.PDFTOPPM_PATH || "pdftoppm", [
      "-f", "1", "-l", "1", "-singlefile", "-scale-to", "720", "-png", "issue.pdf",
    ], {
      ...user, cwd: dir, windowsHide: true, encoding: "buffer",
      env: {
        NODE_ENV: process.env.NODE_ENV, PATH: process.env.PATH, SystemRoot: process.env.SystemRoot,
        HOME: dir, TEMP: dir, TMP: dir, TMPDIR: dir,
      },
      timeout: 15_000, killSignal: "SIGKILL", maxBuffer: 3 * 1024 * 1024,
    });
    return await sharp(stdout).webp({ quality: 78 }).toBuffer();
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

// PDF replacements receive a new URL. Keep the generated image separate from
// the editor's manual cover so that a replacement cannot inherit a stale cover.
export async function getMagazineCover(pdfUrl: string, source?: string | Buffer) {
  const root = getUploadRootPath();
  const dir = path.join(root === "public" ? ".next/cache" : root, ".magazine-covers");
  const key = createHash("sha256").update(pdfUrl).digest("hex");
  const file = path.join(dir, key + ".webp");
  const cached = await readFile(file).catch(() => null);
  if (cached) return cached;
  const existing = pending.get(file);
  if (existing) return existing;

  // Coalesce repeat requests and render one page at a time on a cold archive.
  const job = queue.then(async () => {
    const bytes = await renderCover(pdfUrl, source);
    await mkdir(dir, { recursive: true });
    const temp = file + "." + randomUUID();
    try {
      await writeFile(temp, bytes);
      await rename(temp, file);
    } finally {
      await rm(temp, { force: true });
    }
    return bytes;
  }).catch((error: NodeJS.ErrnoException) => {
    // A damaged or encrypted document must not prevent saving the issue.
    console.warn("Magazine cover unavailable", error.code ?? "render failed");
    return null;
  });
  pending.set(file, job);
  queue = job.then(() => { pending.delete(file); });
  return job;
}
