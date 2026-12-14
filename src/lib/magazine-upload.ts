import { appendUploadPart, finishUpload } from "./upload-parts";
import { storeMagazinePdf } from "./s3";

export function appendMagazinePart(adminId: string, id: string, size: number, offset: number, part: File) {
  return appendUploadPart({ scope: "magazine", adminId, id, size }, offset, part,
    (bytes) => bytes.includes("%PDF-"));
}

export function finishMagazinePdf(adminId: string, form: FormData) {
  const size = Number(form.get("pdfSize"));
  return finishUpload({ scope: "magazine", adminId, id: String(form.get("pdfId")), size },
    (source) => storeMagazinePdf(source, size, String(form.get("pdfName") ?? "issue.pdf")));
}
