import { uploadGalleryVideoPart } from "@/actions/admin";
import { prepareGalleryPhotos } from "./compress-gallery-images";
import { galleryMediaError, galleryVideoType } from "./gallery-images";
import { PART_BYTES } from "./upload-size";

// Keep the original order while sending large videos outside the final 25 MB image request.
export async function appendGalleryMedia(form: FormData, files: File[], report: (message: string) => void) {
  const error = galleryMediaError(files);
  if (error) throw new Error(error);
  const photos = await prepareGalleryPhotos(files.filter((file) => !galleryVideoType(file)), report);
  let photoIndex = 0;
  for (const [index, file] of files.entries()) {
    const ext = galleryVideoType(file);
    if (!ext) {
      form.append("photos", photos[photoIndex++]);
      continue;
    }
    const id = crypto.randomUUID();
    for (let offset = 0; offset < file.size; offset += PART_BYTES) {
      const data = new FormData();
      data.set("part", file.slice(offset, offset + PART_BYTES), "part");
      report(`동영상 전송 중 (${index + 1}/${files.length}) · ${Math.floor(100 * offset / file.size)}%`);
      const message = await uploadGalleryVideoPart(id, ext, file.size, offset, data);
      if (message) throw new Error(message);
    }
    form.append("photos", `${id}:${ext}:${file.size}`);
  }
}
