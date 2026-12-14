"use client";

import { useEffect, useEffectEvent, useRef, useState } from "react";
import { Upload, X } from "lucide-react";
import { clipboardImages, galleryImageAccept, galleryImageError } from "@/lib/gallery-images";
import { cn } from "@/lib/utils";

type Props = {
  files: File[];
  multiple?: boolean;
  disabled: boolean;
  onChange: (files: File[]) => void;
  onError: (error: string | null) => void;
};

function Preview({ file }: { file: File }) {
  const ref = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const url = URL.createObjectURL(file);
    if (ref.current) ref.current.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);
  // eslint-disable-next-line @next/next/no-img-element -- temporary, local file preview
  return <img ref={ref} alt="" className="h-20 w-full bg-muted object-contain" />;
}

export function GalleryImagePicker({ files, multiple = false, disabled, onChange, onError }: Props) {
  const [dragOver, setDragOver] = useState(false);

  function select(incoming: File[]) {
    if (disabled || !incoming.length) return;
    const next = multiple ? [...files, ...incoming] : incoming;
    const error = galleryImageError(next, multiple);
    onError(error);
    if (!error) onChange(next);
  }

  const handlePaste = useEffectEvent((event: ClipboardEvent) => {
    if (disabled || event.defaultPrevented || !event.clipboardData) return;
    if (event.target instanceof HTMLElement && event.target.isContentEditable) return;
    const images = clipboardImages(event.clipboardData);
    if (!images.length) return;
    event.preventDefault();
    select(images);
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
          accept={galleryImageAccept}
          multiple={multiple}
          disabled={disabled}
          aria-label={multiple ? "앨범 사진 선택" : "표지 이미지 선택"}
          onChange={(e) => {
            select(Array.from(e.currentTarget.files ?? []));
            e.currentTarget.value = "";
          }}
        />
        <Upload className="size-5 text-muted-foreground" aria-hidden />
        <span className="text-sm font-medium">
          {multiple ? "사진을" : "표지 이미지를"} 클릭해서 선택하거나 끌어다 놓으세요
        </span>
        <span className="text-sm text-brand">복사한 이미지 붙여넣기 (Ctrl+V / ⌘V)</span>
        <span className="text-xs text-muted-foreground">
          {multiple ? "여러 장 선택 가능" : "권장 1200×800px"} · JPEG/PNG/WebP/GIF · 한 번에 최대 25MB
        </span>
      </label>
      {files.length > 0 && (
        <ul className="mt-2 flex flex-wrap gap-2" aria-label="선택한 이미지" aria-live="polite">
          {files.map((file, index) => (
            <li key={index} className="w-36 border border-border p-1.5">
              <Preview file={file} />
              <div className="mt-1 flex items-center gap-1">
                <span className="min-w-0 flex-1 truncate text-xs" title={file.name}>{file.name}</span>
                <button
                  type="button"
                  aria-label={`${index + 1}번째 이미지 제거`}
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
