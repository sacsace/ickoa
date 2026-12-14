const imageExtensions: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
};

export const galleryImageAccept = Object.keys(imageExtensions).join(",");

export function clipboardImages(data: DataTransfer): File[] {
  // Browsers can expose the same image in both collections.
  const files = Array.from(data.files);
  if (!files.length) {
    for (const item of Array.from(data.items)) {
      if (item.kind !== "file") continue;
      const file = item.getAsFile();
      if (file) files.push(file);
    }
  }
  return files.filter((file) => file.type.startsWith("image/")).map((file) => {
    // The upload route determines the response type from the filename.
    const ext = imageExtensions[file.type];
    const suffix = file.name.match(/\.([^.]+)$/)?.[1].toLowerCase().replace(/^jpeg$/, "jpg");
    if (!ext || suffix === ext) return file;
    return new File([file], `image.${ext}`, { type: file.type });
  });
}

export function galleryImageError(files: File[], multiple: boolean) {
  if (!multiple && files.length > 1) return "표지 이미지는 한 장만 선택해 주세요.";
  if (files.some((file) => !Object.hasOwn(imageExtensions, file.type))) {
    return "JPEG, PNG, WebP, GIF 이미지만 사용할 수 있습니다.";
  }
  if (files.some((file) => !file.size)) return "내용이 없는 이미지 파일은 사용할 수 없습니다.";
  // Leave room for the rest of the form in the 26 MB server action request.
  if (files.reduce((total, file) => total + file.size, 0) > 25 * 1024 * 1024) {
    return "한 번에 최대 25MB까지 업로드할 수 있습니다.";
  }
  return null;
}
