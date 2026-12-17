"use client";

import Link from "next/link";
import { useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { BusinessSort } from "@/lib/business-sort";
import {
  BusinessDirectoryTable,
  type BusinessListItem,
} from "@/components/business/business-directory-table";
import {
  GuideListControls,
  GuideListPaginationFooter,
} from "@/components/guide/guide-list-controls";

export function BusinessDirectoryPanel({
  rows, sort, page, totalPages, totalCount, all,
  currentUserId,
  manageAll = false,
  loggedIn,
  mineOnly = false,
}: {
  rows: { business: BusinessListItem; number: number }[];
  sort: BusinessSort;
  page: number;
  totalPages: number;
  totalCount: number;
  all: boolean;
  currentUserId?: string | null;
  manageAll?: boolean;
  loggedIn: boolean;
  mineOnly?: boolean;
}) {
  const router = useRouter();
  const search = useSearchParams();
  const [pending, startTransition] = useTransition();
  function navigate(changes: Record<string, string>) {
    const params = new URLSearchParams(search);
    params.delete("page");
    for (const [key, value] of Object.entries(changes)) {
      if (value) params.set(key, value);
      else params.delete(key);
    }
    startTransition(() => router.push(`/business?${params}`, { scroll: false }));
  }
  const pagination = {
    page, totalPages,
    viewMode: all ? "all" as const : "page" as const,
    onPageChange: (value: number) => navigate({ page: String(value) }),
  };

  function changeSort(key: BusinessSort["key"]) {
    const ascending = key === sort.key ? sort.direction === "descending" : key !== "number";
    navigate({ sort: key, order: ascending ? "asc" : "desc" });
  }

  return (
    <div aria-busy={pending} className="mt-8 w-full border border-border bg-card aria-busy:opacity-70">
      <div className="border-b border-border px-4 py-3 md:px-5">
        <GuideListControls
          {...pagination}
          query=""
          onQueryChange={() => {}}
          onViewModeChange={(mode) => navigate({ view: mode === "all" ? "all" : "" })}
          filteredCount={totalCount}
          totalCount={totalCount}
          showSearch={false}
          countLabel="곳"
        />
        {mineOnly ? (
          <p className="mt-2 text-xs text-muted-foreground">내 등록 기업만 표시 중</p>
        ) : null}
      </div>

      {rows.length === 0 ? (
        <div className="px-4 py-16 text-center md:px-5">
          <p className="text-sm text-muted-foreground">검색 결과가 없습니다.</p>
          {loggedIn ? (
            <Link
              href="/business/new"
              className="mt-3 inline-block text-sm font-medium text-brand hover:underline"
            >
              이 기업을 직접 등록하기
            </Link>
          ) : (
            <Link
              href={`/login?callbackUrl=${encodeURIComponent("/business/new")}`}
              className="mt-3 inline-block text-sm font-medium text-brand hover:underline"
            >
              로그인 후 등록하기
            </Link>
          )}
        </div>
      ) : (
        <>
          <BusinessDirectoryTable
            rows={rows}
            sort={sort}
            onSort={changeSort}
            currentUserId={currentUserId}
            manageAll={manageAll}
          />
          <div className="border-t border-border px-4 py-3 md:px-5">
            <GuideListPaginationFooter {...pagination} />
          </div>
        </>
      )}
    </div>
  );
}
