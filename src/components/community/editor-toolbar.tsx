"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlignCenter, AlignJustify, AlignLeft, AlignRight, Baseline, Bold, Highlighter,
  ImageIcon, IndentDecrease, IndentIncrease, Italic, Link2, Link2Off, List,
  ListOrdered, Quote, Redo2, RemoveFormatting, Strikethrough, Table2, Underline, Undo2,
  type LucideIcon,
} from "lucide-react";
import { InsertTableDialog } from "@/components/community/insert-table-dialog";

type Tool = [label: string, icon: LucideIcon, command: string, value?: string];
const groups: Tool[][] = [
  [
    ["굵게", Bold, "bold"], ["기울임", Italic, "italic"],
    ["밑줄", Underline, "underline"], ["취소선", Strikethrough, "strikeThrough"],
  ],
  [
    ["왼쪽 정렬", AlignLeft, "justifyLeft"], ["가운데 정렬", AlignCenter, "justifyCenter"],
    ["오른쪽 정렬", AlignRight, "justifyRight"], ["양쪽 정렬", AlignJustify, "justifyFull"],
  ],
  [
    ["글머리 기호", List, "insertUnorderedList"], ["번호 매기기", ListOrdered, "insertOrderedList"],
    ["내어쓰기", IndentDecrease, "outdent"], ["들여쓰기", IndentIncrease, "indent"],
    ["인용", Quote, "formatBlock", "blockquote"],
  ],
  [
    ["링크", Link2, "createLink"], ["링크 해제", Link2Off, "unlink"],
    ["이미지", ImageIcon, "image"], ["표 삽입", Table2, "table"],
  ],
  [
    ["실행 취소", Undo2, "undo"], ["다시 실행", Redo2, "redo"],
    ["서식 제거", RemoveFormatting, "removeFormat"],
  ],
];

const palettes = [
  { name: "글자 색상", icon: Baseline, command: "foreColor",
    colors: ["#1c2430", "#dc2626", "#c2410c", "#15803d", "#0369a1", "#1d4ed8", "#7e22ce", "#ffffff"] },
  { name: "형광펜", icon: Highlighter, command: "hiliteColor",
    colors: ["#fef08a", "#fecaca", "#fed7aa", "#bbf7d0", "#a5f3fc", "#bfdbfe", "#e9d5ff", "transparent"] },
];
const colorNames = ["기본", "빨강", "주황", "초록", "하늘", "파랑", "보라", "흰색"];
const buttonClass = "inline-flex size-8 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-brand disabled:opacity-40";
const selectClass = "h-8 rounded border border-border bg-card px-1.5 text-xs text-foreground";

export function EditorToolbar({
  run, uploading, imageSelected, onInsertTable,
}: {
  run: (command: string, value?: string) => void;
  uploading: boolean;
  imageSelected: boolean;
  onInsertTable: (rows: number, columns: number, header: boolean) => void;
}) {
  const [palette, setPalette] = useState<string | null>(null);
  const [tableOpen, setTableOpen] = useState(false);
  const colorsRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!palette) return;
    function close(e: PointerEvent) {
      if (!colorsRef.current?.contains(e.target as Node)) setPalette(null);
    }
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [palette]);

  return (
    <div
      role="group"
      aria-label="본문 서식"
      className="flex flex-wrap items-center gap-1 border-b border-border bg-muted/40 px-2 py-1.5"
      onKeyDown={(e) => { if (e.key === "Escape") setPalette(null); }}
    >
      <select
        className={selectClass}
        aria-label="문단 형식"
        value=""
        onChange={(e) => run("formatBlock", e.target.value)}
      >
        <option value="" disabled>문단</option>
        <option value="p">본문</option>
        <option value="h2">제목</option>
        <option value="h3">소제목</option>
      </select>
      <select
        className={selectClass}
        aria-label="글자 크기"
        value=""
        onChange={(e) => run("fontSize", e.target.value)}
      >
        <option value="" disabled>글자 크기</option>
        <option value="2">작게</option>
        <option value="3">보통</option>
        <option value="4">크게</option>
        <option value="5">아주 크게</option>
        <option value="6">가장 크게</option>
      </select>
      <div ref={colorsRef} className="relative flex">
        {palettes.map(({ name, icon: Icon, command, colors }) => (
          <div key={command}>
            <button
              type="button"
              title={name}
              aria-label={name}
              aria-expanded={palette === command}
              className={buttonClass}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => setPalette(palette === command ? null : command)}
            >
              <Icon className="size-4" />
            </button>
            {palette === command && (
              <div className="absolute right-0 top-full z-40 grid w-max grid-cols-[repeat(4,1.75rem)] gap-1 rounded border border-border bg-card p-2 shadow-md max-[340px]:left-0">
                {colors.map((color, i) => {
                  const label = color === "transparent" ? "지우기" : color === "#fef08a" ? "노랑" : colorNames[i];
                  return (
                    <button
                      key={color}
                      type="button"
                      title={label}
                      aria-label={`${name} ${label}`}
                      className="size-7 rounded border border-border text-sm hover:ring-2 hover:ring-brand"
                      style={{ backgroundColor: color }}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => {
                        run(command, color);
                        setPalette(null);
                      }}
                    >
                      {color === "transparent" && "×"}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ))}
      </div>
      {groups.map((group) => (
        <div key={group[0][2]} className="flex border-l border-border pl-1">
          {group.map(([label, Icon, command, value]) => (
            <button
              key={command}
              type="button"
              title={label}
              aria-label={label}
              aria-haspopup={command === "table" ? "dialog" : undefined}
              data-image-resize-ui={command.startsWith("justify") ? "" : undefined}
              disabled={(uploading && command === "image") || (imageSelected && command === "justifyFull")}
              className={buttonClass}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => command === "table" ? setTableOpen(true) : run(command, value)}
            >
              <Icon className="size-4" />
            </button>
          ))}
        </div>
      ))}
      {uploading && <span className="text-xs text-muted-foreground">업로드 중...</span>}
      {tableOpen && <InsertTableDialog onInsert={onInsertTable} onClose={() => setTableOpen(false)} />}
    </div>
  );
}
