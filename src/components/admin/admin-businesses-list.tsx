"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useMemo, useState, useTransition } from "react";
import { ArrowDown, ArrowUp, ArrowUpDown } from "lucide-react";
import { sortAdminBusinesses, type AdminBusinessSort } from "@/lib/business-sort";
import { AdminPageHeader } from "@/components/admin/admin-page-header";
import { AdminConfirmDialog } from "@/components/admin/admin-confirm-dialog";
import { AdminEmptyRow } from "@/components/admin/admin-board-ui";
import {
  AdminListControls,
  AdminListPaginationFooter,
  AdminTableShell,
  ADMIN_TABLE_ROW_CLASS,
  useAdminList,
} from "@/components/admin/admin-list-controls";
import { Button } from "@/components/ui/button";
import { deleteBusiness } from "@/actions/admin";

type Item = {
  id: string;
  name: string;
  category: string;
  region: string;
  address: string;
};

const columns = [
  ["number", "번호", "w-16"],
  ["name", "기업명", ""],
  ["category", "업종", "w-24"],
  ["region", "지역", "w-28"],
] as const;

export function AdminBusinessesList({
  items,
  categories: categoryOptions,
}: {
  items: Item[];
  categories: string[];
}) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [deleteTarget, setDeleteTarget] = useState<Item | null>(null);
  const [category, setCategory] = useState<string | null>(null);

  const categoryFiltered = useMemo(() => {
    if (!category) return items;
    return items.filter((item) => item.category === category);
  }, [items, category]);

  const getSearchText = useCallback(
    (item: Item) => `${item.name} ${item.address} ${item.region} ${item.category}`,
    [],
  );
  const list = useAdminList(categoryFiltered, getSearchText);
  const [sort, setSort] = useState<AdminBusinessSort>({ key: "name", direction: "ascending" });
  const rows = useMemo(() => sortAdminBusinesses(list.filtered, sort), [list.filtered, sort]);

  function sortBy(key: AdminBusinessSort["key"]) {
    setSort({
      key,
      direction: sort.key === key && sort.direction === "ascending" ? "descending" : "ascending",
    });
    list.setPage(1);
  }

  const categories = useMemo(() => {
    const fromData = Array.from(new Set(items.map((i) => i.category)));
    const ordered = categoryOptions.filter((c) => fromData.includes(c));
    const extra = fromData.filter((c) => !categoryOptions.includes(c)).sort();
    return [...ordered, ...extra];
  }, [items, categoryOptions]);

  return (
    <>
      <AdminPageHeader title="한인 기업 디렉토리" subtitle={`총 ${items.length}곳`} />
      <AdminListControls
        query={list.query}
        onQueryChange={list.setQuery}
        viewMode={list.viewMode}
        onViewModeChange={list.setViewMode}
        page={list.page}
        totalPages={list.totalPages}
        onPageChange={list.setPage}
        filteredCount={list.filteredCount}
        totalCount={items.length}
        searchPlaceholder="기업명, 업종, 지역, 주소 검색..."
        actions={
          <>
            <Link href="/admin/businesses/categories">
              <Button size="sm" variant="outline">
                업종 관리
              </Button>
            </Link>
            <Link href="/admin/businesses/bulk">
              <Button size="sm" variant="outline">
                일괄 등록
              </Button>
            </Link>
            <Link href="/admin/businesses/new">
              <Button size="sm">기업 등록</Button>
            </Link>
          </>
        }
        filters={
          categories.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => { setCategory(null); list.setPage(1); }}
                className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                  category === null
                    ? "bg-foreground text-background"
                    : "bg-muted text-muted-foreground hover:text-foreground"
                }`}
              >
                전체
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => {
                    setCategory((prev) => (prev === cat ? null : cat));
                    list.setPage(1);
                  }}
                  className={`px-3 py-1.5 text-xs font-medium transition-colors ${
                    category === cat
                      ? "bg-foreground text-background"
                      : "bg-muted text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          ) : null
        }
      />
      <AdminTableShell>
        <table className="w-full min-w-[720px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-border bg-muted/50">
              {columns.map(([key, label, width]) => {
                const active = sort.key === key;
                const Icon = !active ? ArrowUpDown : sort.direction === "ascending" ? ArrowUp : ArrowDown;
                return (
                  <th key={key} scope="col" aria-sort={active ? sort.direction : undefined} className={width}>
                    <button
                      type="button"
                      onClick={() => sortBy(key)}
                      className={`flex w-full items-center gap-1 whitespace-nowrap py-2.5 font-medium hover:bg-muted focus-visible:outline-offset-[-2px] ${key === "name" ? "px-3" : "justify-center"} ${active ? "text-brand" : "text-muted-foreground"}`}
                    >
                      {label}
                      <Icon aria-hidden className={`size-3.5 ${active ? "" : "opacity-50"}`} />
                    </button>
                  </th>
                );
              })}
              <th className="w-28 px-3 py-2.5 text-center font-medium text-muted-foreground">관리</th>
            </tr>
          </thead>
          <tbody>
            {list.pageItems(rows).map(({ item, number }) => (
              <tr
                key={item.id}
                className={`${ADMIN_TABLE_ROW_CLASS} group cursor-pointer`}
                onClick={(event) => {
                  if (event.target instanceof Element && event.target.closest("a, button")) return;
                  // Allow copying part of the address without opening the editor.
                  if (window.getSelection()?.isCollapsed === false) return;
                  router.push(`/admin/businesses/${item.id}`);
                }}
              >
                <td className="px-3 py-3 text-center text-muted-foreground">
                  {number}
                </td>
                <td className="max-w-[360px] truncate px-3 py-3" title={`${item.name} · ${item.address}`}>
                  <Link
                    href={`/admin/businesses/${item.id}`}
                    className="font-medium group-hover:text-brand group-hover:underline focus-visible:underline"
                  >
                    {item.name}
                  </Link>
                  <span className="text-muted-foreground"> · {item.address}</span>
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-center text-muted-foreground">
                  {item.category}
                </td>
                <td className="whitespace-nowrap px-3 py-3 text-center text-muted-foreground">
                  {item.region}
                </td>
                <td className="px-3 py-3 text-center">
                  <div className="inline-flex items-center gap-2">
                    <Link
                      href={`/admin/businesses/${item.id}`}
                      className="text-xs text-brand hover:underline"
                    >
                      수정
                    </Link>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => setDeleteTarget(item)}
                      className="text-xs text-red-600 hover:text-red-700 disabled:opacity-40"
                    >
                      삭제
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {rows.length === 0 && (
              <AdminEmptyRow
                colSpan={5}
                message={items.length === 0 ? "등록된 기업이 없습니다." : "검색 결과가 없습니다."}
              />
            )}
          </tbody>
        </table>
      </AdminTableShell>
      <AdminListPaginationFooter
        viewMode={list.viewMode}
        page={list.page}
        totalPages={list.totalPages}
        onPageChange={list.setPage}
      />
      <AdminConfirmDialog
        open={deleteTarget !== null}
        title="기업 삭제"
        description={
          deleteTarget
            ? `「${deleteTarget.name}」을(를) 디렉토리에서 삭제합니다.`
            : ""
        }
        confirmLabel="삭제"
        destructive
        loading={isPending}
        onConfirm={() => {
          if (!deleteTarget) return;
          const id = deleteTarget.id;
          startTransition(async () => {
            await deleteBusiness(id);
            setDeleteTarget(null);
            router.refresh();
          });
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </>
  );
}
