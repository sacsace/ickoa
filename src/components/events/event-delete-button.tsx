"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { AdminConfirmDialog } from "@/components/admin/admin-confirm-dialog";
import { useAlert } from "@/components/providers/alert-provider";
import { deleteSiteEvent } from "@/actions/events";

export function EventDeleteButton({ eventId, title }: { eventId: string; title: string }) {
  const router = useRouter();
  const alert = useAlert();
  const [open, setOpen] = useState(false);
  const [isPending, startTransition] = useTransition();

  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="border-red-200 text-red-600 hover:bg-red-50"
        onClick={() => setOpen(true)}
      >
        삭제
      </Button>
      <AdminConfirmDialog
        open={open}
        title="행사 삭제"
        description={`「${title}」 행사와 참가 신청 기록이 모두 삭제됩니다. 접수만 마감하려면 수정 화면에서 ‘접수 마감’을 선택하세요.`}
        confirmLabel="삭제"
        destructive
        loading={isPending}
        onConfirm={() => {
          startTransition(async () => {
            try {
              await deleteSiteEvent(eventId);
              setOpen(false);
              router.push("/events");
              router.refresh();
            } catch {
              setOpen(false);
              await alert({
                title: "삭제 실패",
                message: "삭제 권한이 없거나 로그인 상태가 아닙니다.",
                variant: "error",
              });
            }
          });
        }}
        onCancel={() => setOpen(false)}
      />
    </>
  );
}
