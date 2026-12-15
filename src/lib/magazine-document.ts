import { MAX_PDF_BYTES } from "./magazine-size";
export { magazineCoverError } from "./magazine-size";

export const MAX_MAGAZINE_BYTES = 25 * 1024 * 1024;

const formats = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
} as const;

export const MAGAZINE_ACCEPT = [".pdf", ".doc", ".docx", ...Object.values(formats)].join(",");

export function magazineDocumentType(file: File) {
  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext === "pdf" || ext === "doc" || ext === "docx") return ext;
  // Some file pickers supply a MIME type but no extension.
  if (!file.name.includes(".")) {
    return (Object.keys(formats) as (keyof typeof formats)[]).find((key) => formats[key] === file.type);
  }
}

export function magazineDocumentError(file: File) {
  const format = magazineDocumentType(file);
  if (!format) return "PDF, DOC, DOCX 파일만 등록할 수 있습니다.";
  if (!file.size) return "빈 파일입니다. 다른 파일을 선택해 주세요.";
  if (format === "pdf") return file.size > MAX_PDF_BYTES ? "PDF는 최대 200MB까지 등록할 수 있습니다." : undefined;
  if (file.size > MAX_MAGAZINE_BYTES) return "Word 파일은 25MB까지 등록할 수 있습니다.";
}
