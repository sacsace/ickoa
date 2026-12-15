import sharp from "sharp";
import { MAX_GALLERY_IMAGE_BYTES } from "./gallery-images";

// The browser resizes still images before sending them. Handle multi-frame files
// and older upload clients here so the stored file also respects the size cap.
export async function compressStoredPhoto(input: Buffer) {
  const source = sharp(input, { animated: true, limitInputPixels: 80_000_000 });
  const { format, width, pages = 1 } = await source.metadata();
  if (!["jpeg", "png", "webp", "gif"].includes(format)) throw new Error("지원하지 않는 사진 형식입니다.");
  if (format === "png" && input.subarray(0, 65536).toString("latin1").split("IDAT", 1)[0].includes("acTL")) {
    throw new Error("움직이는 PNG는 5MB 이하로 올려 주세요.");
  }
  let targetWidth = width;
  for (const quality of [90, 82, 78, 78, 78, 78]) {
    const image = source.clone();
    if (pages === 1) image.autoOrient();
    if (targetWidth < width) image.resize({ width: targetWidth, withoutEnlargement: true });
    const output = await image.webp({ quality, effort: 3 }).toBuffer();
    if (output.length <= MAX_GALLERY_IMAGE_BYTES) return output;
    if (quality <= 82) {
      targetWidth = Math.max(1, Math.floor(targetWidth * 0.92 * Math.sqrt(MAX_GALLERY_IMAGE_BYTES / output.length)));
    }
  }
  throw new Error("사진을 5MB 이하로 압축하지 못했습니다. 해상도를 줄여 다시 올려 주세요.");
}
