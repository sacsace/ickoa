"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Upload, X } from "lucide-react";
import {
  clipboardMedia, galleryBytes, galleryMediaAccept, galleryMediaError, galleryVideoType, MAX_GALLERY_BYTES,
} from "@/lib/gallery-images";
import { cn } from "@/lib/utils";

type Props = {
  files: File[];
  firstAsCover?: boolean;
  disabled: boolean;
  onChange: (files: File[]) => void;
  onError: (error: string | null) => void;
};

function Preview({ file }: { file: File }) {
  const ref = useRef<HTMLImageElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    const target = ref.current ?? videoRef.current;
    if (target) target.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  if (galleryVideoType(file)) {
    return <video ref={videoRef} aria-label={file.name} muted playsInline controls preload="metadata"
      className="h-20 w-full bg-black object-contain" />;
  }
  // eslint-disable-next-line @next/next/no-img-element -- temporary, local file preview
  return <img ref={ref} alt="" className="h-20 w-full bg-muted object-contain" />;
}

export function GalleryImagePicker({ files, firstAsCover, disabled, onChange, onError }: Props) {
  const [dragOver, setDragOver] = useState(false);
  const photoBytes = galleryBytes(files.filter((file) => !galleryVideoType(file)));

  function select(incoming: File[]) {
    if (disabled || !incoming.length) return;
    const next = [...files, ...incoming];
    const error = galleryMediaError(next);
    onError(error);
    if (!error) onChange(next);
  }

  const handlePaste = useEffectEvent((event: ClipboardEvent) => {
    if (disabled || event.defaultPrevented || !event.clipboardData) return;
    if (event.target instanceof HTMLElement && event.target.isContentEditable) return;
    const media = clipboardMedia(event.clipboardData);
    if (!media.length) return;
    event.preventDefault();
    select(media);
  });

  // Each album screen has one picker. Pasting works even before a field is focused.
  useEffect(() => {
    document.addEventListener("paste", handlePaste);
    return () => document.removeEventListener("paste", handlePaste);
  }, []);

  return (
    <div
      onDragOver={(e) => {
        e.preventDefault();
        if (!disabled && e.dataTransfer.types.includes("Files")) setDragOver(true);
      }}
      onDragLeave={(e) => {
        if (!(e.relatedTarget instanceof Node) || !e.currentTarget.contains(e.relatedTarget)) setDragOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDragOver(false);
        select(Array.from(e.dataTransfer.files));
      }}
    >
      <label className={cn(
        "flex cursor-pointer flex-col items-center gap-2 border border-dashed border-border bg-muted/30 px-4 py-6 text-center focus-within:ring-2 focus-within:ring-brand",
        dragOver && "border-brand bg-brand/5",
        disabled && "cursor-not-allowed opacity-50",
      )}>
        <input
          type="file"
          className="sr-only"
          accept={galleryMediaAccept}
          multiple
          disabled={disabled}
          aria-label="앨범 사진·동영상 여러 개 선택"
          onChange={(e) => {
            select(Array.from(e.currentTarget.files ?? []));
            e.currentTarget.value = "";
          }}
        />
        <span className="inline-flex items-center gap-2 rounded-[3px] bg-brand px-4 py-2 text-sm font-semibold text-white">
          <Upload className="size-4" aria-hidden />
          사진·동영상 여러 개 선택
        </span>
        <span className="text-sm">파일을 끌어다 놓거나 이 화면 어디서든 <strong>Ctrl+V</strong> (Mac ⌘V)로 붙여넣으세요.</span>
        {firstAsCover && <span className="text-xs text-brand">첫 번째 파일이 앨범 표지로 사용됩니다.</span>}
        <span className="text-xs text-muted-foreground">
          사진 JPEG/PNG/WebP/GIF · 합계 25MB 초과 시 정지 이미지 자동 압축
          <br />동영상 MP4/WebM/MOV · 파일당 최대 200MB (MP4 H.264 권장)
        </span>
      </label>
      <p role="status" className="mt-2 text-sm font-medium empty:hidden">
        {files.length > 0 && `선택한 파일 ${files.length}개 · ${(galleryBytes(files) / 1024 / 1024).toFixed(1)}MB`}
        {photoBytes > MAX_GALLERY_BYTES && <span className="ml-2 text-xs text-brand">업로드할 때 사진을 자동으로 압축합니다.</span>}
      </p>
      {files.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2" aria-label="선택한 파일">
          {files.map((file, index) => (
            <li key={index} className="relative w-36 border border-border p-1.5">
              <Preview file={file} />
              {firstAsCover && index === 0 && (
                <span className="absolute left-1.5 top-1.5 bg-brand px-2 py-0.5 text-xs font-medium text-white">표지</span>
              )}
              <div className="mt-1 flex items-center gap-1">
                <span className="min-w-0 flex-1 truncate text-xs" title={file.name}>{file.name}</span>
                <button
                  type="button"
                  aria-label={`${index + 1}번째 파일 제거`}
                  disabled={disabled}
                  className="p-1 text-muted-foreground hover:text-red-600"
                  onClick={() => {
                    onError(null);
                    onChange(files.filter((_, i) => i !== index));
                  }}
                >
                  <X className="size-4" aria-hidden />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
