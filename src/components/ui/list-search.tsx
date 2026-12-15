import Form from "next/form";
import Link from "next/link";
import { Search } from "lucide-react";
import type { ReactNode } from "react";

export function ListSearchInput({
  query, placeholder, onQueryChange,
}: {
  query: string;
  placeholder: string;
  onQueryChange?: (value: string) => void;
}) {
  return (
    <label className="relative block min-w-0 flex-1">
      <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      <input
        type="search"
        name="q"
        aria-label={placeholder}
        placeholder={placeholder}
        autoComplete="off"
        // Extensions can add attributes such as data-sharkid before hydration.
        suppressHydrationWarning
        {...(onQueryChange
          ? { value: query, onChange: (event) => onQueryChange(event.target.value) }
          : { defaultValue: query })}
        className="h-9 w-full min-w-0 rounded-sm border border-border bg-card pl-9 pr-2 text-sm outline-none focus:border-brand focus:ring-1 focus:ring-brand"
      />
    </label>
  );
}

export function ListSearch({
  query, count, placeholder, filters = {}, actions, children,
}: {
  query: string;
  count: number;
  placeholder: string;
  filters?: Record<string, string>;
  actions?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
      <div className="flex flex-wrap items-center gap-1.5">
        {children}
        <span role="status" className="text-sm text-muted-foreground">
          {query ? "검색 결과" : "총"} <strong className="font-semibold text-foreground">{count}</strong>건
        </span>
      </div>
      <div className="flex w-full flex-wrap items-center justify-end gap-2 lg:max-w-xl lg:flex-1">
        <Form action="" scroll={false} role="search" aria-label={placeholder}
          className="flex min-w-0 basis-full items-center gap-2 sm:flex-1">
          {Object.entries(filters).map(([name, value]) => (
            <input key={name} type="hidden" name={name} value={value} />
          ))}
          <ListSearchInput key={query} query={query} placeholder={placeholder} />
          <button type="submit" className="h-9 shrink-0 rounded-sm bg-brand px-3 text-xs font-semibold text-background hover:opacity-90">
            검색
          </button>
          {query && (
            <Link href={`?${new URLSearchParams(filters)}`} scroll={false}
              className="inline-flex h-9 shrink-0 items-center rounded-sm border border-border px-3 text-xs hover:bg-muted">
              초기화
            </Link>
          )}
        </Form>
        {actions}
      </div>
    </div>
  );
}
