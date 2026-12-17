"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { Search } from "lucide-react";

export function BusinessSearch({ categories }: { categories: string[] }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [q, setQ] = useState(searchParams.get("q") ?? "");

  function handleSearch(e: React.FormEvent) {
    e.preventDefault();
    const params = new URLSearchParams(searchParams);
    if (q.trim()) params.set("q", q.trim());
    else params.delete("q");
    params.delete("page");
    router.push(`/business?${params.toString()}`);
  }

  const activeCategory = searchParams.get("category");

  function filterCategory(cat: string | null) {
    const params = new URLSearchParams(searchParams);
    if (!cat) params.delete("category");
    else params.set("category", cat);
    params.delete("page");
    router.push(`/business?${params.toString()}`);
  }

  return (
    <div>
      <form onSubmit={handleSearch} role="search" aria-label="기업 검색" className="relative max-w-xl">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <input
          type="search"
          aria-label="기업명, 업종, 지역, 주소 검색"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="기업명, 업종, 지역, 주소 검색"
          className="h-12 w-full rounded-xl border border-border bg-card pl-11 pr-20 text-sm outline-none focus:border-brand"
          autoComplete="off"
          suppressHydrationWarning
        />
        <button type="submit" className="absolute right-2 top-1/2 h-8 -translate-y-1/2 rounded-sm bg-brand px-3 text-xs font-semibold text-background hover:opacity-90">
          검색
        </button>
      </form>
      <div className="mt-4 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => filterCategory(null)}
          className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
            !activeCategory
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
            onClick={() => filterCategory(cat)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${
              activeCategory === cat
                ? "bg-foreground text-background"
                : "bg-muted text-muted-foreground hover:text-foreground"
            }`}
          >
            {cat}
          </button>
        ))}
      </div>
    </div>
  );
}
