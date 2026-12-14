export { MAX_UPLOAD_BYTES as MAX_PDF_BYTES, PART_BYTES as PDF_PART_BYTES } from "./upload-size";
export const MAX_COVER_BYTES = 25 * 1024 * 1024;

export function magazineCoverError(file: File) {
  if (!/\.(jpe?g|png|webp)$/i.test(file.name) || !/^image\/(jpeg|png|webp)$/.test(file.type)) {
    return "표지에는 JPEG, PNG, WebP 이미지를 선택해 주세요.";
  }
  if (!file.size) return "빈 이미지입니다. 다른 파일을 선택해 주세요.";
  if (file.size > MAX_COVER_BYTES) return "표지 이미지는 25MB까지 등록할 수 있습니다.";
}
