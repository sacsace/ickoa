"use client";

import { useEffect, useId, useRef, useState } from "react";
import { FileUp, Upload, X } from "lucide-react";
import { cn } from "@/lib/utils";

type AdminFileUploadProps = {
  name: string;
  accept: string;
  disabled?: boolean;
  hint?: string;
  buttonLabel?: string;
  validateFile?: (file: File) => string | undefined;
  onFileChange?: (file: File | null) => void;
};

function formatBytes(bytes: number) {
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function AdminFileUpload({
  name,
  accept,
  disabled,
  hint,
  buttonLabel,
  validateFile,
  onFileChange,
}: AdminFileUploadProps) {
  const inputId = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (preview) return () => URL.revokeObjectURL(preview);
  }, [preview]);

  function pickFile(next: File | null) {
    setError(undefined);
    setFile(next);
    setPreview(next?.type.startsWith("image/") ? URL.createObjectURL(next) : null);
    onFileChange?.(next);
    if (inputRef.current) {
      const dt = new DataTransfer();
      if (next) dt.items.add(next);
      inputRef.current.files = dt.files;
    }
  }

  function handleFiles(files: FileList | null) {
    if (!files?.length || disabled) return;
    const next = files[0];
    const message = validateFile && files.length > 1
      ? "파일을 한 번에 하나씩 선택해 주세요."
      : validateFile?.(next);
    if (message) {
      pickFile(null);
      setError(message);
      return;
    }
    pickFile(next);
  }

  return (
    <div
      className={cn("space-y-2", dragOver && "bg-brand/5 ring-2 ring-brand")}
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
        handleFiles(e.dataTransfer.files);
      }}
    >
      <input
        ref={inputRef}
        id={inputId}
        name={name}
        type="file"
        accept={accept}
        disabled={disabled}
        hidden={!!buttonLabel}
        className="peer sr-only"
        onChange={(e) => handleFiles(e.target.files)}
      />

      {buttonLabel ? (
        <div className="flex items-center border border-dashed border-border bg-muted/30">
          <button
            type="button"
            disabled={disabled}
            aria-label={buttonLabel}
            aria-describedby={`${inputId}-description`}
            onClick={() => inputRef.current?.click()}
            className="flex min-w-0 flex-1 cursor-pointer flex-col items-start gap-3 p-4 text-left hover:bg-brand/5 focus-visible:outline-brand disabled:cursor-not-allowed disabled:opacity-50 sm:flex-row sm:items-center"
          >
            <span className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-[3px] bg-brand px-4 text-sm font-semibold text-white">
              <FileUp className="size-4" aria-hidden />
              {buttonLabel}
            </span>
            <span id={`${inputId}-description`} className="min-w-0 text-sm" aria-live="polite">
              <span className="block break-all font-medium">
                {file ? `${file.name} · ${formatBytes(file.size)}` : "클릭하거나 파일을 여기에 끌어다 놓으세요"}
              </span>
              <span className="mt-1 block text-xs text-muted-foreground">{hint}</span>
            </span>
          </button>
          {file && (
            <button type="button" aria-label="파일 제거" disabled={disabled} onClick={() => pickFile(null)}
              className="mr-2 shrink-0 p-2 text-muted-foreground hover:text-foreground">
              <X className="size-4" />
            </button>
          )}
        </div>
      ) : !file ? (
        <label
          htmlFor={inputId}
          className={cn(
            "flex cursor-pointer flex-col items-center justify-center gap-2 border border-dashed border-border bg-muted/30 px-4 py-8 text-center transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-brand",
            disabled && "cursor-not-allowed opacity-50",
          )}
        >
          <Upload className="h-5 w-5 text-muted-foreground" />
          <span className="text-sm font-medium text-foreground">
            클릭하거나 파일을 끌어다 놓으세요
          </span>
          {hint && <span className="max-w-md text-xs leading-relaxed text-muted-foreground">{hint}</span>}
        </label>
      ) : (
        <div className="border border-border bg-muted/20 p-3">
          <div className="flex items-start gap-3">
            {preview ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={preview} alt="" className="h-20 w-32 shrink-0 object-cover" />
            ) : (
              <div className="flex h-20 w-32 shrink-0 items-center justify-center bg-muted text-xs text-muted-foreground">
                미리보기 없음
              </div>
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{file.name}</p>
              <p className="text-xs text-muted-foreground">{formatBytes(file.size)}</p>
              <button
                type="button"
                disabled={disabled}
                onClick={() => pickFile(null)}
                className="mt-2 inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
              >
                <X className="h-3.5 w-3.5" />
                파일 제거
              </button>
            </div>
          </div>
        </div>
      )}
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
    </div>
  );
}
