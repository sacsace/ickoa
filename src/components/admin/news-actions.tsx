"use client";

import Link from "next/link";
import { useState, useTransition } from "react";
import { deleteNews } from "@/actions/admin";
import { AdminConfirmDialog } from "@/components/admin/admin-confirm-dialog";
import { newsSections, type NewsType } from "@/lib/news-type";

export function NewsActions({ id, title, type }: { id: string; title: string; type: NewsType }) {
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, startTransition] = useTransition();
  return (
    <div className="flex items-center gap-3 text-sm">
      {error && <span role="alert" className="text-red-600">글을 삭제하지 못했습니다.</span>}
      <Link href={`${newsSections[type].href}/${id}`} className="text-brand hover:underline">수정</Link>
      <button type="button" className="py-2 text-red-600 hover:underline" onClick={() => setOpen(true)}>삭제</button>
      <AdminConfirmDialog
        open={open}
        title={`${newsSections[type].label} 삭제`}
        description={`「${title}」 글을 삭제할까요?`}
        destructive
        confirmLabel="삭제"
        loading={busy}
        onCancel={() => setOpen(false)}
        onConfirm={() => startTransition(async () => {
          try {
            await deleteNews(id);
            window.location.assign(type === "notice" ? "/news?type=notice" : "/news");
          } catch {
            setError(true);
          } finally {
            setOpen(false);
          }
        })}
      />
    </div>
  );
}
