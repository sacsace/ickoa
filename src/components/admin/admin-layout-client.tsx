"use client";

import { usePathname } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { CircleCheck } from "lucide-react";
import { AdminShell } from "@/components/admin/admin-shell";

const AdminSuccessContext = createContext<((message: string) => void) | null>(null);

export function useAdminSuccessToast() {
  const notify = useContext(AdminSuccessContext);
  if (!notify) throw new Error("useAdminSuccessToast requires AdminLayoutClient");
  return notify;
}

export function AdminLayoutClient({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const [notice, setNotice] = useState<{ message: string } | null>(null);
  const notify = useCallback((message: string) => setNotice({ message }), []);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 2500);
    return () => window.clearTimeout(timer);
  }, [notice]);

  if (pathname === "/admin/login") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-muted/40 px-4 py-12">
        <div className="w-full max-w-md">{children}</div>
      </div>
    );
  }

  return (
    <AdminSuccessContext.Provider value={notify}>
      <AdminShell>{children}</AdminShell>
      <div role="status" className="pointer-events-none fixed inset-x-4 top-16 z-50 flex justify-center">
        {notice && (
          <div className="flex items-center gap-2 rounded-md bg-emerald-800 px-4 py-2.5 text-sm font-medium text-white shadow-md">
            <CircleCheck size={17} aria-hidden="true" />
            {notice.message}
          </div>
        )}
      </div>
    </AdminSuccessContext.Provider>
  );
}
