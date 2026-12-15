import { MAX_UPLOAD_BYTES } from "./upload-size";

export const imageExtensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export const galleryMediaAccept = [
  ...Object.keys(imageExtensions), "video/mp4", "video/webm", "video/quicktime", ".mp4", ".webm", ".mov",
].join(",");

export function galleryVideoType(file: File) {
  if (file.type === "video/mp4") return "mp4";
  if (file.type === "video/webm") return "webm";
  if (file.type === "video/quicktime") return "mov";
  if (!file.type || file.type === "application/octet-stream") {
    const ext = file.name.split(".").pop()?.toLowerCase();
    if (ext === "mp4" || ext === "mov" || ext === "webm") return ext;
  }
  return null;
}

export function isGalleryVideo(src: string) {
  return /\.(mp4|webm|mov)(?:[?#]|$)/i.test(src);
}
// Leave room for the rest of the form in the 26 MB server action request.
export const MAX_GALLERY_BYTES = 25 * 1024 * 1024;
export const MAX_GALLERY_IMAGE_BYTES = 5 * 1024 * 1024;

export function galleryBytes(files: File[]) {
  return files.reduce((sum, file) => sum + file.size, 0);
}

export function needsPhotoCompression(photos: File[]) {
  return photos.some((file) => file.size > MAX_GALLERY_IMAGE_BYTES) || galleryBytes(photos) > MAX_GALLERY_BYTES;
}

export function clipboardMedia(data: DataTransfer): File[] {
  // Browsers can expose the same image in both collections.
  const files = Array.from(data.files);
  if (!files.length) {
    for (const item of Array.from(data.items)) {
      if (item.kind !== "file") continue;
      const file = item.getAsFile();
      if (file) files.push(file);
    }
  }
  return files.filter((file) => file.type.startsWith("image/") || galleryVideoType(file)).map((file) => {
    // The upload route determines the response type from the filename.
    const ext = imageExtensions[file.type];
    const suffix = file.name.match(/\.([^.]+)$/)?.[1].toLowerCase().replace(/^jpeg$/, "jpg");
    if (!ext || suffix === ext) return file;
    return new File([file], `image.${ext}`, { type: file.type });
  });
}

export function galleryMediaError(files: File[]) {
  if (files.some((file) => !file.size)) return "내용이 없는 파일은 사용할 수 없습니다.";
  if (files.some((file) => galleryVideoType(file) && file.size > MAX_UPLOAD_BYTES)) {
    return "동영상은 파일당 최대 200MB까지 등록할 수 있습니다.";
  }
  return galleryImageError(files.filter((file) => !galleryVideoType(file)));
}

export function galleryImageError(files: File[]) {
  if (files.some((file) => !Object.hasOwn(imageExtensions, file.type))) {
    return "사진은 JPEG, PNG, WebP, GIF 형식, 동영상은 MP4, WebM, MOV 형식을 선택해 주세요.";
  }
  if (files.some((file) => !file.size)) return "내용이 없는 이미지 파일은 사용할 수 없습니다.";
  return null;
}
