import { execFile } from "node:child_process";
import { existsSync } from "node:fs";
import { chown, mkdtemp, readFile, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
import { magazineDocumentError, magazineDocumentType, MAX_MAGAZINE_BYTES } from "./magazine-document";

const run = promisify(execFile);
export class MagazineFileError extends Error {}

function officeExecutable() {
  if (process.env.LIBREOFFICE_PATH) return process.env.LIBREOFFICE_PATH;
  if (process.platform !== "win32") return "soffice";
  const installed = path.join(process.env.ProgramFiles ?? "C:\\Program Files", "LibreOffice/program/soffice.com");
  return existsSync(installed) ? installed : path.resolve("node_modules/.cache/ickoa-libreoffice/program/soffice.com");
}

async function convertWord(buffer: Buffer, format: "doc" | "docx") {
  // One private profile per conversion prevents concurrent jobs from sharing files or locks.
  const dir = await mkdtemp(path.join(tmpdir(), "ickoa-word-"));
  const input = path.join(dir, `issue.${format}`);
  const output = path.join(dir, "issue.pdf");
  try {
    await writeFile(input, buffer, { mode: 0o600 });
    // The volume writer runs as root in Docker. Run the document reader unprivileged.
    const user = process.getuid?.() === 0 ? { uid: 65534, gid: 65534 } : undefined;
    if (user) {
      await chown(input, user.uid, user.gid);
      await chown(dir, user.uid, user.gid);
    }
    await run(officeExecutable(), [
      `-env:UserInstallation=${pathToFileURL(path.join(dir, "profile")).href}`,
      "--headless", "--norestore", "--convert-to", "pdf:writer_pdf_Export",
      "--outdir", dir, input,
    ], {
      ...user,
      cwd: dir,
      windowsHide: true,
      timeout: 60_000,
      killSignal: "SIGKILL",
      env: {
        NODE_ENV: process.env.NODE_ENV,
        PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, LANG: "C.UTF-8",
        HOME: dir, USERPROFILE: dir, TMPDIR: dir, TEMP: dir, TMP: dir,
      },
    });
    const info = await stat(output);
    if (!info.isFile() || !info.size) throw new Error("Invalid PDF output");
    if (info.size > MAX_MAGAZINE_BYTES) throw new MagazineFileError("변환한 PDF가 25MB를 초과합니다.");
    return await readFile(output);
  } catch (error) {
    if (error instanceof MagazineFileError) throw error;
    const cause = error as NodeJS.ErrnoException;
    if (cause.syscall?.startsWith("spawn") && cause.code === "ENOENT") {
      throw new MagazineFileError("Word 변환기가 설치되어 있지 않습니다. PDF 파일을 선택해 주세요.");
    }
    throw new MagazineFileError("Word 문서를 PDF로 변환할 수 없습니다. 암호 설정과 파일 상태를 확인하거나 PDF로 저장해 주세요.");
  } finally {
    await rm(dir, { recursive: true, force: true, maxRetries: 3 });
  }
}

/** Only the final PDF goes to public storage. Never trust an extension alone. */
export async function prepareMagazinePdf(file: File) {
  const format = magazineDocumentType(file);
  const message = magazineDocumentError(file);
  if (!format || message) throw new MagazineFileError(message ?? "PDF 또는 Word 파일을 선택해 주세요.");
  const input = Buffer.from(await file.arrayBuffer());
  if (format === "docx" && (!input.subarray(0, 4).equals(Buffer.from("504b0304", "hex")) ||
      !input.includes("[Content_Types].xml") || !input.includes("word/document.xml") ||
      input.includes("vbaProject.bin"))) {
    throw new MagazineFileError("유효한 DOCX 문서를 선택해 주세요. 암호나 매크로가 있는 문서는 PDF로 저장해 주세요.");
  }
  if (format === "doc" && (!input.subarray(0, 8).equals(Buffer.from("d0cf11e0a1b11ae1", "hex")) ||
      !input.includes(Buffer.from("WordDocument", "utf16le")))) {
    throw new MagazineFileError("유효한 DOC 문서를 선택해 주세요.");
  }
  const buffer = format === "pdf" ? input : await convertWord(input, format);
  if (!buffer.subarray(0, 1024).includes("%PDF-")) throw new MagazineFileError("유효한 PDF 파일을 선택해 주세요.");
  const filename = file.name.replace(/\.(pdf|docx?)$/i, "") + ".pdf";
  return { buffer, filename };
}
