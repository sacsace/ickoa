import { uploadMagazinePart } from "@/actions/admin";
import { MAX_PDF_BYTES, PDF_PART_BYTES } from "./magazine-size";

export async function sendMagazinePdf(pdf: File, form: FormData, progress: (percent: number) => void) {
  if (!pdf.size || pdf.size > MAX_PDF_BYTES) return "PDF는 최대 200MB까지 등록할 수 있습니다.";
  if (!(await pdf.slice(0, 1024).text()).includes("%PDF-")) return "유효한 PDF 파일을 선택해 주세요.";
  const id = crypto.randomUUID();
  progress(0);
  for (let offset = 0; offset < pdf.size; offset += PDF_PART_BYTES) {
    const end = Math.min(offset + PDF_PART_BYTES, pdf.size);
    const data = new FormData();
    data.set("part", pdf.slice(offset, end), "part");
    const error = await uploadMagazinePart(id, pdf.size, offset, data);
    if (error) return error;
    progress(Math.floor(100 * end / pdf.size));
  }
  form.set("pdfId", id);
  form.set("pdfSize", String(pdf.size));
  form.set("pdfName", pdf.name);
}
