"use client";

import { useMemo, useState } from "react";
import { MapPin, Phone, Globe, ExternalLink } from "lucide-react";
import { GoogleBusinessMap } from "@/components/maps/google-business-map";
import { BusinessContactLinks } from "@/components/business/business-contact-links";
import { ListSearchInput } from "@/components/ui/list-search";
import { matchesQuery } from "@/lib/list-search";

type Business = {
  id: string;
  name: string;
  category: string;
  region: string;
  address: string;
  phone: string | null;
  website: string | null;
  mapsUrl?: string | null;
  lat: number | null;
  lng: number | null;
};

export function BusinessMapClient({
  businesses,
  categories,
}: {
  businesses: Business[];
  categories?: string[];
}) {
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const categoryOptions = useMemo(() => {
    if (categories?.length) return categories;
    return Array.from(new Set(businesses.map((b) => b.category).filter(Boolean))).sort();
  }, [businesses, categories]);

  const filtered = useMemo(() => businesses.filter((business) =>
    (!activeCategory || business.category === activeCategory) &&
    matchesQuery(query, business.name, business.category, business.region, business.address),
  ), [businesses, activeCategory, query]);

  const mappable = useMemo(
    () => filtered.filter((b): b is Business & { lat: number; lng: number } =>
      b.lat != null && b.lng != null && Math.abs(b.lat) <= 90 && Math.abs(b.lng) <= 180),
    [filtered],
  );

  const selected = mappable.find((b) => b.id === selectedId);
  function changeCategory(category: string | null) {
    setActiveCategory(category);
    setSelectedId(null);
  }

  return (
    <>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => changeCategory(null)}
            className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${!activeCategory ? "bg-foreground text-background" : "bg-muted text-muted-foreground hover:text-foreground"}`}
          >
            전체
          </button>
          {categoryOptions.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => changeCategory(cat)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-all ${activeCategory === cat ? "bg-foreground text-background" : "bg-muted text-muted-foreground hover:text-foreground"}`}
            >
              {cat}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          지도 표시 {mappable.length}곳
          {filtered.length !== mappable.length
            ? ` · 좌표 없음 ${filtered.length - mappable.length}곳`
            : ""}
        </p>
        <div className="w-full sm:max-w-md">
          <ListSearchInput query={query} onQueryChange={(value) => {
            setSelectedId(null);
            setQuery(value);
          }} placeholder="기업명, 업태, 지역, 주소 검색" />
        </div>
      </div>

      <div className="w-full space-y-4">
        {mappable.length > 0 && (
          <div className="w-full min-w-0 overflow-hidden rounded-2xl border border-border">
            <GoogleBusinessMap
              businesses={mappable}
              onSelect={setSelectedId}
              selectedId={selectedId ?? undefined}
            />
          </div>
        )}

        <div className="w-full min-w-0 overflow-hidden rounded-2xl border border-border bg-card p-5 md:p-6">
          {selected ? (
            <div className="min-w-0">
              <span className="inline-block max-w-full truncate rounded-lg bg-muted px-3 py-1 text-xs text-muted-foreground">
                {selected.category}
              </span>
              <h3 className="mt-2 break-words text-xl font-bold leading-snug">
                {selected.name}
              </h3>
              <div className="mt-4 grid gap-3 text-sm text-muted-foreground sm:grid-cols-2 lg:grid-cols-4">
                <div className="flex items-start gap-2 sm:col-span-2 lg:col-span-2">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                  <span className="min-w-0 break-all">{selected.address}</span>
                </div>
                {selected.phone ? (
                  <div className="flex items-start gap-2">
                    <Phone className="mt-0.5 h-4 w-4 shrink-0" />
                    <BusinessContactLinks value={selected.phone} type="tel" />
                  </div>
                ) : null}
                {selected.website ? (
                  <div className="flex items-start gap-2">
                    <Globe className="mt-0.5 h-4 w-4 shrink-0" />
                    <span className="min-w-0 break-all">{selected.website}</span>
                  </div>
                ) : null}
                {selected.mapsUrl ? (
                  <a
                    href={selected.mapsUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 text-brand hover:underline"
                  >
                    <ExternalLink className="h-4 w-4 shrink-0" />
                    구글맵 열기
                  </a>
                ) : null}
              </div>
            </div>
          ) : (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {query.trim() && !filtered.length ? "검색 결과가 없습니다." : mappable.length === 0
                ? "표시할 지도 위치가 없습니다. 기업 등록 시 구글맵 링크를 입력해 주세요."
                : "지도에서 기업을 선택하세요"}
            </p>
          )}
        </div>
      </div>
    </>
  );
}
