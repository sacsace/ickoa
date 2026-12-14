"use client";

import { useEffect, useRef, useState } from "react";
import { EditorToolbar } from "@/components/community/editor-toolbar";
import { blankTableHtml, moveTableCaret, tabularTextHtml } from "@/components/community/editor-table";
import { cn } from "@/lib/utils";
import { sanitizePostHtml } from "@/lib/sanitize-html";

type ContentEditorProps = {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  className?: string;
  editorClassName?: string;
  /** 입력 영역 최소 높이(px). Tailwind 미적용 이슈 대비 인라인으로 적용 */
  minHeight?: number;
};

const IMAGE_SIZE_PRESETS = [25, 50, 75, 100];
const MIN_IMAGE_WIDTH = 10;

function imageContainerWidth(img: HTMLImageElement) {
  let parent = img.parentElement;
  while (parent && !parent.clientWidth) parent = parent.parentElement;
  if (!parent) return 1;
  const css = getComputedStyle(parent);
  const width = parent.clientWidth - parseFloat(css.paddingLeft) - parseFloat(css.paddingRight);
  return Math.max(1, width);
}

function imageWidthPercent(img: HTMLImageElement) {
  const width = img.style.width;
  const percent = width.endsWith("%")
    ? parseFloat(width)
    : (img.getBoundingClientRect().width / imageContainerWidth(img)) * 100;
  return Math.min(100, Math.max(MIN_IMAGE_WIDTH, Math.round(percent)));
}

export function ContentEditor({
  value,
  onChange,
  placeholder = "내용",
  className,
  editorClassName,
  minHeight = 280,
}: ContentEditorProps) {
  const ref = useRef<HTMLDivElement>(null);
  const lastRange = useRef<Range | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const synced = useRef(false);
  const resizeDrag = useRef<{ pointerId: number; x: number; width: number; container: number } | null>(null);
  const imageCount = value.match(/<img\b/gi)?.length ?? 0;
  const [uploading, setUploading] = useState(false);
  const [selectedImg, setSelectedImg] = useState<HTMLImageElement | null>(null);
  const [imageNumber, setImageNumber] = useState(0);
  const [imgWidth, setImgWidth] = useState(100);
  const [handlePos, setHandlePos] = useState<{ top: number; left: number } | null>(
    null,
  );

  useEffect(() => {
    if (!ref.current || synced.current) return;
    ref.current.innerHTML = sanitizePostHtml(value || "");
    synced.current = true;
  }, [value]);

  useEffect(() => {
    function rememberSelection() {
      const selection = window.getSelection();
      if (!selection?.rangeCount) return;
      const range = selection.getRangeAt(0);
      if (ref.current?.contains(range.commonAncestorContainer)) {
        lastRange.current = range.cloneRange();
      }
    }
    document.addEventListener("selectionchange", rememberSelection);
    return () => document.removeEventListener("selectionchange", rememberSelection);
  }, []);

  useEffect(() => {
    const editor = ref.current;
    const wrap = editor?.parentElement;
    if (!selectedImg || !editor || !wrap) return;
    const img = selectedImg;
    img.classList.add("is-selected");

    function updateHandle() {
      if (!wrap || !editor?.contains(img)) return;
      const rect = img.getBoundingClientRect();
      const bounds = wrap.getBoundingClientRect();
      setHandlePos({
        top: rect.bottom - bounds.top,
        left: (img.style.marginLeft === "auto" && img.style.marginRight !== "auto"
          ? rect.left : rect.right) - bounds.left,
      });
    }

    function clearIfOutside(e: MouseEvent) {
      const target = e.target;
      if (!(target instanceof Element)) return;
      if (target.closest("[data-image-resize-ui]")) return;
      if (target instanceof HTMLImageElement && editor?.contains(target)) return;
      setSelectedImg(null);
    }

    // Loading an image or wrapping text above it can move the handle.
    const observer = new ResizeObserver(updateHandle);
    const styles = new MutationObserver(updateHandle);
    styles.observe(img, { attributes: true, attributeFilter: ["style"] });
    observer.observe(img);
    observer.observe(editor);
    editor.addEventListener("scroll", updateHandle);
    document.addEventListener("click", clearIfOutside);
    return () => {
      img.classList.remove("is-selected");
      observer.disconnect();
      styles.disconnect();
      editor.removeEventListener("scroll", updateHandle);
      document.removeEventListener("click", clearIfOutside);
    };
  }, [selectedImg]);

  function emitChange() {
    if (!ref.current) return;
    if (selectedImg && !ref.current.contains(selectedImg)) setSelectedImg(null);
    onChange(sanitizePostHtml(ref.current.innerHTML));
  }

  function focusEditor() {
    const editor = ref.current;
    if (!editor) return;
    const range = lastRange.current;
    editor.focus({ preventScroll: true });
    if (range && editor.contains(range.commonAncestorContainer)) {
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    }
  }

  function run(command: string, commandValue?: string) {
    if (command === "image") {
      fileRef.current?.click();
      return;
    }
    if (command === "createLink") {
      const url = window.prompt("링크 URL을 입력하세요", "https://")?.trim();
      if (!url) return;
      commandValue = url;
    }
    if (selectedImg && command.startsWith("justify")) {
      const img = ref.current?.querySelector<HTMLImageElement>("img.is-selected");
      if (!img) return;
      img.style.marginLeft = command === "justifyLeft" ? "0px" : "auto";
      img.style.marginRight = command === "justifyRight" ? "0px" : "auto";
      emitChange();
      return;
    }
    focusEditor();
    const css = ["fontSize", "foreColor", "hiliteColor", "indent", "outdent"].includes(command)
      || command.startsWith("justify");
    if (css) document.execCommand("styleWithCSS", false, "true");
    try {
      document.execCommand(command, false, commandValue);
    } finally {
      if (css) document.execCommand("styleWithCSS", false, "false");
    }
    emitChange();
  }

  function selectImage(img: HTMLImageElement) {
    const editor = ref.current;
    if (!editor || !editor.contains(img) || img === selectedImg) return;
    setHandlePos(null);
    setSelectedImg(img);
    setImageNumber(Array.from(editor.querySelectorAll("img")).indexOf(img) + 1);
    setImgWidth(imageWidthPercent(img));
  }

  function applyImageWidth(percent: number, commit = true) {
    const img = ref.current?.querySelector<HTMLImageElement>("img.is-selected");
    if (!img || img !== selectedImg) return;
    const width = Math.min(100, Math.max(MIN_IMAGE_WIDTH, Math.round(percent)));
    img.style.width = `${width}%`;
    img.style.maxWidth = "100%";
    img.style.height = "auto";
    img.removeAttribute("width");
    img.removeAttribute("height");
    setImgWidth(width);
    if (commit) emitChange();
  }

  function startImageResize(e: React.PointerEvent<HTMLSpanElement>) {
    if (!selectedImg || !e.isPrimary || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    const centered = selectedImg.style.marginLeft === "auto" && selectedImg.style.marginRight === "auto";
    const direction = centered ? 2 : selectedImg.style.marginLeft === "auto" ? -1 : 1;
    resizeDrag.current = {
      pointerId: e.pointerId,
      x: e.clientX,
      width: imageWidthPercent(selectedImg),
      container: imageContainerWidth(selectedImg) / direction,
    };
  }

  function moveImageResize(e: React.PointerEvent<HTMLSpanElement>) {
    const drag = resizeDrag.current;
    if (!drag || e.pointerId !== drag.pointerId) return;
    applyImageWidth(drag.width + ((e.clientX - drag.x) / drag.container) * 100, false);
  }

  function finishImageResize(e: React.PointerEvent<HTMLSpanElement>) {
    if (resizeDrag.current?.pointerId !== e.pointerId) return;
    resizeDrag.current = null;
    emitChange();
  }

  function insertTableContent(html: string) {
    const editor = ref.current;
    if (!editor) return;
    focusEditor();
    const selection = window.getSelection();
    const node = selection?.anchorNode;
    const table = (node instanceof Element ? node : node?.parentElement)?.closest("table");
    if (table && editor.contains(table)) {
      // Insert a second table after the current one, never inside a cell.
      const after = document.createRange();
      after.setStartAfter(table);
      after.collapse(true);
      selection?.removeAllRanges();
      selection?.addRange(after);
    }
    const tail = /<\/table>\s*$/i.test(html) ? "<p><br></p>" : "";
    document.execCommand("insertHTML", false, html + tail);
    const inserted = editor.querySelector<HTMLTableElement>("table[data-editor-insert]");
    if (inserted) {
      delete inserted.dataset.editorInsert;
      const first = inserted.rows[0]?.cells[0];
      if (first) selection?.collapse(first, 0);
    }
    emitChange();
  }

  function insertImageHtml(url: string, alt = "이미지") {
    const editor = ref.current;
    if (!editor) return;
    focusEditor();
    const img = document.createElement("img");
    img.src = url;
    img.alt = alt;
    img.style.cssText = "width: 100%; max-width: 100%; height: auto;";
    img.dataset.editorInsert = "true";
    document.execCommand("insertHTML", false, `<p>${img.outerHTML}</p><p><br></p>`);
    const inserted = editor.querySelector<HTMLImageElement>("img[data-editor-insert]");
    if (inserted) {
      delete inserted.dataset.editorInsert;
      selectImage(inserted);
    }
    emitChange();
  }

  async function uploadImageFile(file: File) {
    setUploading(true);
    try {
      const body = new FormData();
      body.append("file", file);
      const res = await fetch("/api/upload/content-image", {
        method: "POST",
        body,
        credentials: "include",
      });
      const data = (await res.json().catch(() => ({}))) as {
        url?: string;
        error?: string;
      };
      if (!res.ok || !data.url) {
        throw new Error(data.error || "이미지 업로드에 실패했습니다.");
      }
      insertImageHtml(data.url, file.name);
    } catch (err) {
      window.alert(
        err instanceof Error ? err.message : "이미지 업로드에 실패했습니다.",
      );
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function onPaste(e: React.ClipboardEvent<HTMLDivElement>) {
    const html = e.clipboardData.getData("text/html");
    // Office apps may include both an editable table and a screenshot of it.
    const table = /<table\b/i.test(html)
      ? sanitizePostHtml(html, { fromClipboard: true })
      : tabularTextHtml(e.clipboardData.getData("text/plain"));
    if (table) {
      e.preventDefault();
      insertTableContent(table);
      return;
    }
    const items = Array.from(e.clipboardData?.items ?? []);
    const imageItem = items.find((item) => item.type.startsWith("image/"));
    if (!imageItem) return;
    const file = imageItem.getAsFile();
    if (!file) return;
    e.preventDefault();
    await uploadImageFile(file);
  }

  async function onDrop(e: React.DragEvent<HTMLDivElement>) {
    const file = Array.from(e.dataTransfer.files).find((f) =>
      f.type.startsWith("image/"),
    );
    if (!file) return;
    e.preventDefault();
    await uploadImageFile(file);
  }

  function onEditorClick(e: React.MouseEvent<HTMLDivElement>) {
    const target = e.target;
    if (target instanceof HTMLImageElement) {
      e.preventDefault();
      selectImage(target);
    }
  }

  const editorChrome =
    "[&_a]:text-brand [&_a]:underline [&_blockquote]:border-l-2 [&_blockquote]:border-border [&_blockquote]:pl-3 [&_blockquote]:text-muted-foreground [&_h2]:mb-2 [&_h2]:text-lg [&_h2]:font-bold [&_h3]:mb-1 [&_h3]:text-base [&_h3]:font-semibold [&_img]:relative [&_img]:my-3 [&_img]:h-auto [&_img]:max-w-full [&_img]:cursor-pointer [&_img]:rounded-lg [&_img.is-selected]:outline [&_img.is-selected]:outline-2 [&_img.is-selected]:outline-brand [&_img.is-selected]:outline-offset-2 [&_li]:my-0.5 [&_ol]:my-2 [&_ol]:list-decimal [&_ol]:pl-5 [&_ul]:my-2 [&_ul]:list-disc [&_ul]:pl-5";

  return (
    <div className={cn("border border-border bg-card", className)}>
      <input
        ref={fileRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void uploadImageFile(file);
        }}
      />
      <div className="sticky top-[73px] z-30 bg-card lg:top-[151px] [.admin-shell_&]:top-0">
        <EditorToolbar
          run={run}
          uploading={uploading}
          imageSelected={!!selectedImg}
          onInsertTable={(rows, columns, header) => insertTableContent(blankTableHtml(rows, columns, header))}
        />
        {imageCount > 0 && (
          <div
            data-image-resize-ui
            role="group"
            aria-label="이미지 크기 조절"
            className="flex flex-wrap items-center gap-2 border-b border-border bg-card px-3 py-2 text-xs"
          >
            <span className="font-semibold">이미지 크기</span>
            <select
              aria-label="크기를 조절할 이미지"
              className="h-8 rounded border border-border bg-background px-1"
              value={selectedImg ? imageNumber : 0}
              onChange={(e) => {
                const img = ref.current?.querySelectorAll("img")[Number(e.target.value) - 1];
                if (img) selectImage(img);
                else setSelectedImg(null);
              }}
            >
              <option value={0}>이미지 선택</option>
              {Array.from({ length: imageCount }, (_, i) => (
                <option key={i} value={i + 1}>이미지 {i + 1}</option>
              ))}
            </select>
            {selectedImg ? (
              <>
                <label className="flex items-center gap-2">
                  <input
                    type="range"
                    aria-label="이미지 너비"
                    aria-valuetext={`${imgWidth}%`}
                    min={MIN_IMAGE_WIDTH}
                    max={100}
                    value={imgWidth}
                    onChange={(e) => applyImageWidth(e.target.valueAsNumber)}
                    className="h-8 w-32 cursor-pointer accent-brand"
                  />
                  <span className="w-10 font-semibold tabular-nums">{imgWidth}%</span>
                </label>
                <div className="flex gap-1">
                  {IMAGE_SIZE_PRESETS.map((percent) => (
                    <button
                      key={percent}
                      type="button"
                      aria-pressed={imgWidth === percent}
                      className={cn(
                        "h-8 rounded border px-2",
                        imgWidth === percent
                          ? "border-brand bg-brand text-white"
                          : "border-border bg-card text-foreground hover:bg-muted",
                      )}
                      onClick={() => applyImageWidth(percent)}
                    >
                      {percent}%
                    </button>
                  ))}
                </div>
                <span className="hidden text-muted-foreground xl:inline">
                  이미지 모서리를 끌어 조절할 수도 있습니다.
                </span>
              </>
            ) : (
              <span className="text-muted-foreground">
                본문에서 크기를 조절할 이미지를 클릭하세요.
              </span>
            )}
          </div>
        )}
      </div>
      <div className="relative w-full" style={{ minHeight }}>
        {!value || value === "<br>" || value === "<p><br></p>" ? (
          <span className="pointer-events-none absolute left-3 top-3 z-10 text-sm text-muted-foreground">
            {placeholder}
          </span>
        ) : null}
        <div
          ref={ref}
          role="textbox"
          aria-multiline
          aria-label={placeholder}
          contentEditable
          suppressContentEditableWarning
          style={{ minHeight }}
          className={cn(
            "rich-content block w-full overflow-auto px-3 py-3 text-sm leading-relaxed outline-none",
            editorChrome,
            editorClassName,
          )}
          onInput={emitChange}
          onBlur={emitChange}
          onPaste={onPaste}
          onKeyDown={(e) => {
            if (e.key === "Tab" && moveTableCaret(e.currentTarget, e.shiftKey)) e.preventDefault();
          }}
          onClick={onEditorClick}
          onDragOver={(e) => {
            if (Array.from(e.dataTransfer.types).includes("Files")) {
              e.preventDefault();
            }
          }}
          onDrop={onDrop}
        />
        {selectedImg && handlePos ? (
          <span
            data-image-resize-ui
            aria-hidden="true"
            title="드래그하여 크기 조절"
            className="absolute z-20 size-6 -translate-x-1/2 -translate-y-1/2 cursor-nwse-resize touch-none select-none rounded-md border-2 border-white bg-brand shadow"
            style={{ top: handlePos.top, left: handlePos.left }}
            onPointerDown={startImageResize}
            onPointerMove={moveImageResize}
            onLostPointerCapture={finishImageResize}
          />
        ) : null}
      </div>
    </div>
  );
}
