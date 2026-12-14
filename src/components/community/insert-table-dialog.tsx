"use client";

import { useEffect, useId, useRef } from "react";
import { Button } from "@/components/ui/button";

export function InsertTableDialog({ onInsert, onClose }: {
  onInsert: (rows: number, columns: number, header: boolean) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const rows = useRef<HTMLInputElement>(null);
  const columns = useRef<HTMLInputElement>(null);
  const header = useRef<HTMLInputElement>(null);
  const titleId = useId();

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  function insert() {
    if (!rows.current?.reportValidity() || !columns.current?.reportValidity()) return;
    dialog.current?.close();
    onInsert(rows.current.valueAsNumber, columns.current.valueAsNumber, !!header.current?.checked);
  }

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      onClose={onClose}
      onKeyDown={(e) => {
        if (e.key === "Enter" && e.target instanceof HTMLInputElement) {
          e.preventDefault();
          insert();
        }
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-sm rounded-lg border border-border bg-card p-5 text-sm text-foreground shadow-lg backdrop:bg-black/40"
    >
      <h3 id={titleId} className="mb-4 text-base font-bold">표 삽입</h3>
      <div className="grid grid-cols-2 gap-3">
        <label>행 수
          <input ref={rows} type="number" min={1} max={100} defaultValue={3} required
            className="mt-1 h-10 w-full rounded border border-border bg-background px-3" />
        </label>
        <label>열 수
          <input ref={columns} type="number" min={1} max={20} defaultValue={3} required
            className="mt-1 h-10 w-full rounded border border-border bg-background px-3" />
        </label>
      </div>
      <label className="mt-4 flex items-center gap-2">
        <input ref={header} type="checkbox" defaultChecked className="size-4 accent-brand" />
        첫 행을 제목 행으로 사용
      </label>
      <div className="mt-5 flex justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => dialog.current?.close()}>취소</Button>
        <Button type="button" onClick={insert}>삽입</Button>
      </div>
    </dialog>
  );
}
