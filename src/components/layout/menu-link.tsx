"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useAlert } from "@/components/providers/alert-provider";
import { useLocale } from "@/components/providers/locale-provider";
import { cn } from "@/lib/utils";

type MenuLinkProps = {
  href: string;
  className: string;
  onClick?: () => void;
  children: ReactNode;
};

export function MenuLink({ href, className, onClick, children }: MenuLinkProps) {
  const alert = useAlert();
  const { locale, t } = useLocale();

  if (href !== "/donate") {
    return <Link href={href} className={className} onClick={onClick}>{children}</Link>;
  }

  function showNotice() {
    onClick?.();
    void alert({
      title: t.nav.donate,
      message: locale === "ko" ? "준비중" : "Coming soon",
      confirmLabel: locale === "ko" ? "확인" : "OK",
    });
  }

  return (
    <button
      type="button"
      aria-haspopup="dialog"
      className={cn("cursor-pointer text-left", className)}
      onClick={showNotice}
    >
      {children}
    </button>
  );
}
