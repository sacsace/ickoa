import { galleryBytes, galleryImageError, imageExtensions, MAX_GALLERY_BYTES } from "./gallery-images";

// Canvas encodes only one frame. Leave animated images untouched.
async function preserveAnimation(file: File) {
  if (file.type === "image/jpeg") return false;
  if (file.type === "image/gif") {
    if (typeof ImageDecoder === "undefined") return true;
    const decoder = new ImageDecoder({ data: file.stream(), type: file.type });
    try {
      await decoder.tracks.ready;
      return decoder.tracks.selectedTrack?.animated !== false;
    } finally {
      decoder.close();
    }
  }
  const bytes = new Uint8Array(await file.slice(0, 65536).arrayBuffer());
  if (file.type === "image/webp") return bytes[12] === 0x56 && (bytes[20] & 2) !== 0;
  const header = new TextDecoder("latin1").decode(bytes).split("IDAT", 1)[0];
  return header.includes("acTL");
}

function encode(canvas: HTMLCanvasElement, type: string, quality: number) {
  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((blob) => blob ? resolve(blob) : reject(new Error("이미지 압축 실패")), type, quality);
  });
}

async function compressPhoto(file: File, budget: number) {
  const image = await createImageBitmap(file);
  const canvas = document.createElement("canvas");
  try {
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("이미지 변환을 지원하지 않는 브라우저입니다.");
    let scale = Math.min(1, 4096 / Math.max(image.width, image.height));
    // Keep transparency for PNG/WebP. Always scale from the original pixels.
    const type = file.type === "image/jpeg" ? "image/jpeg" : "image/webp";
    for (let step = 0; step < 12; step++) {
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await encode(canvas, type, step === 0 ? 0.9 : 0.8);
      if (blob.size > 0 && blob.size <= budget) {
        const name = file.name.replace(/\.[^.]+$/, "") + "." + imageExtensions[blob.type];
        return new File([blob], name, { type: blob.type, lastModified: file.lastModified });
      }
      if (step > 0) scale *= Math.min(0.85, 0.95 * Math.sqrt(budget / blob.size));
    }
    throw new Error("이미지 압축 한도 초과");
  } finally {
    image.close();
    canvas.width = canvas.height = 0;
  }
}

export async function prepareGalleryPhotos(files: File[], report: (message: string) => void) {
  const error = galleryImageError(files);
  if (error) throw new Error(error);
  let total = galleryBytes(files);
  if (total <= MAX_GALLERY_BYTES) return files;

  report("사진 크기 확인 중…");
  const result = [...files];
  const candidates: number[] = [];
  let available = MAX_GALLERY_BYTES;
  for (const [i, file] of files.entries()) {
    if (await preserveAnimation(file)) available -= file.size;
    else candidates.push(i);
  }
  if (available <= 0) throw new Error("움직이는 이미지의 합계가 너무 큽니다. 25MB 이하로 나눠 주세요.");

  // Reserve the original sizes of small files, then process large photos one at a time.
  candidates.sort((a, b) => files[b].size - files[a].size);
  while (candidates.length && files[candidates[candidates.length - 1]].size <= available / candidates.length) {
    available -= files[candidates.pop()!].size;
  }
  for (const [position, index] of candidates.entries()) {
    if (total <= MAX_GALLERY_BYTES) break;
    const file = files[index];
    const budget = Math.floor(available / (candidates.length - position));
    report(`사진 압축 중… ${position + 1}/${candidates.length}`);
    try {
      result[index] = await compressPhoto(file, budget);
    } catch {
      throw new Error(`‘${file.name}’ 사진을 압축할 수 없습니다. 파일을 확인하거나 사진을 나눠 올려 주세요.`);
    }
    total -= file.size - result[index].size;
    available -= result[index].size;
  }
  if (total > MAX_GALLERY_BYTES) throw new Error("압축 후에도 25MB를 넘습니다. 사진을 나눠 올려 주세요.");
  return result;
}
