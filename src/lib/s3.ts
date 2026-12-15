import {
  S3Client,
  PutObjectCommand,
  DeleteObjectCommand,
} from "@aws-sdk/client-s3";
import { randomUUID } from "node:crypto";
import { imageExtensions, MAX_GALLERY_IMAGE_BYTES } from "./gallery-images";
import { createReadStream } from "node:fs";
import { copyFile, writeFile, mkdir } from "fs/promises";
import path from "path";

const s3Configured =
  process.env.AWS_ACCESS_KEY_ID &&
  process.env.AWS_SECRET_ACCESS_KEY &&
  process.env.AWS_S3_BUCKET;

const s3 = s3Configured
  ? new S3Client({
      region: process.env.AWS_REGION ?? "ap-south-1",
      credentials: {
        accessKeyId: process.env.AWS_ACCESS_KEY_ID!,
        secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY!,
      },
    })
  : null;

/** Railway 볼륨(/data) 또는 로컬 public (cwd-relative — no process.cwd() for NFT) */
function getUploadRoot() {
  const fromEnv =
    process.env.UPLOAD_ROOT?.trim() ||
    process.env.RAILWAY_VOLUME_MOUNT_PATH?.trim();
  if (fromEnv) return fromEnv;
  return "public";
}

async function writeLocalFile(
  folder: string,
  filename: string,
  buffer: Buffer,
): Promise<string> {
  // Keep URL-safe names only — parentheses/spaces break some static hosts.
  const safeName = filename.replace(/[^\w.\-]/g, "_");
  const localName = `${Date.now()}-${safeName}`;
  const uploadDir = path.join(getUploadRoot(), folder);
  await mkdir(uploadDir, { recursive: true });
  await writeFile(path.join(uploadDir, localName), buffer);
  return `/${folder}/${localName}`;
}

export async function uploadFile(
  buffer: Buffer,
  filename: string,
  mimeType: string,
): Promise<string> {
  const safeName = filename.replace(/[^\w.\-()]/g, "_");
  const key = `uploads/${Date.now()}-${safeName}`;

  if (s3) {
    await s3.send(
      new PutObjectCommand({
        Bucket: process.env.AWS_S3_BUCKET!,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
      }),
    );
    return `https://${process.env.AWS_S3_BUCKET}.s3.${process.env.AWS_REGION ?? "ap-south-1"}.amazonaws.com/${key}`;
  }

  return writeLocalFile("uploads", filename, buffer);
}

export async function uploadMagazineFile(
  buffer: Buffer,
  filename: string,
  mimeType: string,
): Promise<string> {
  return uploadToFolder(buffer, filename, mimeType, "magazine");
}

/** Keep large files off the JS heap when promoting a completed upload. */
export async function storeMagazinePdf(source: string, size: number, filename: string) {
  const stem = filename.replace(/\.pdf$/i, "").replace(/[^\w.-]/g, "_").slice(0, 120);
  const name = `${randomUUID()}-${stem || "issue"}.pdf`;
  return storeLargeFile(source, size, "magazine", name, "application/pdf");
}

export function storeGalleryVideo(source: string, size: number, ext: "mp4" | "mov" | "webm") {
  const type = ext === "mov" ? "video/quicktime" : `video/${ext}`;
  return storeLargeFile(source, size, "uploads", `gallery-${randomUUID()}.${ext}`, type);
}

async function storeLargeFile(source: string, size: number, folder: string, name: string, type: string) {
  const key = `${folder}/${name}`;
  if (s3) {
    await s3.send(new PutObjectCommand({
      Bucket: process.env.AWS_S3_BUCKET!, Key: key, ContentType: type,
      Body: createReadStream(source), ContentLength: size,
    }));
    return `https://${process.env.AWS_S3_BUCKET}.s3.${process.env.AWS_REGION ?? "ap-south-1"}.amazonaws.com/${key}`;
  }
  const dir = path.join(getUploadRoot(), folder);
  await mkdir(dir, { recursive: true });
  await copyFile(source, path.join(dir, name));
  return `/${key}`;
}

export async function uploadHeroFile(
  buffer: Buffer,
  filename: string,
  mimeType: string,
): Promise<string> {
  return uploadToFolder(buffer, filename, mimeType, "hero");
}

export async function uploadGalleryFile(
  buffer: Buffer,
  mimeType: string,
): Promise<string> {
  if (buffer.length > MAX_GALLERY_IMAGE_BYTES) {
    const { compressStoredPhoto } = await import("./gallery-photo");
    buffer = await compressStoredPhoto(buffer);
    mimeType = "image/webp";
  }
  // Clipboard images often share a filename and can arrive within one millisecond.
  return uploadToFolder(buffer, `gallery-${randomUUID()}.${imageExtensions[mimeType]}`, mimeType, "uploads");
}

export async function uploadToHistoryFolder(
  buffer: Buffer,
  filename: string,
  mimeType: string,
): Promise<string> {
  // Store under /uploads (volume already mounted & served on Railway).
  // Keep a history- prefix so files are easy to find.
  const stamped = `history-${filename}`;
  return uploadToFolder(buffer, stamped, mimeType, "uploads");
}

async function uploadToFolder(
  buffer: Buffer,
  filename: string,
  mimeType: string,
  folder: string,
): Promise<string> {
  const safeName = filename.replace(/[^\w.\-]/g, "_");
  const key = `${folder}/${Date.now()}-${safeName}`;

  if (s3) {
    await s3.send(
      new PutObjectCommand({
        Bucket: process.env.AWS_S3_BUCKET!,
        Key: key,
        Body: buffer,
        ContentType: mimeType,
      }),
    );
    return `https://${process.env.AWS_S3_BUCKET}.s3.${process.env.AWS_REGION ?? "ap-south-1"}.amazonaws.com/${key}`;
  }

  return writeLocalFile(folder, filename, buffer);
}

export async function deleteFile(url: string) {
  if (s3 && url.includes("amazonaws.com")) {
    const key = url.split(".amazonaws.com/")[1];
    if (key) {
      await s3.send(
        new DeleteObjectCommand({
          Bucket: process.env.AWS_S3_BUCKET!,
          Key: key,
        }),
      );
    }
  }
}

export function isS3Enabled() {
  return !!s3Configured;
}

export function getUploadRootPath() {
  return getUploadRoot();
}
