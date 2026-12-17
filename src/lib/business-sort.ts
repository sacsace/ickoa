import type { BusinessListItem } from "@/components/business/business-directory-table";

const sortKeys = ["number", "category", "name", "address", "region", "phone", "website"] as const;
export type BusinessSort = {
  key: typeof sortKeys[number];
  direction: "ascending" | "descending";
};

export const defaultBusinessSort: BusinessSort = { key: "category", direction: "descending" };

export function directorySort(sort?: string, order?: string): BusinessSort {
  const key = sortKeys.find((key) => key === sort);
  if (!key) return defaultBusinessSort;
  return { key, direction: order === "desc" ? "descending" : "ascending" };
}
const collator = new Intl.Collator("ko-KR", { numeric: true, sensitivity: "base" });

export type AdminBusinessSort = {
  key: "number" | "name" | "category" | "region";
  direction: BusinessSort["direction"];
};

export function sortAdminBusinesses<T extends Pick<BusinessListItem, "id" | "name" | "category" | "region">>(
  items: T[],
  { key, direction }: AdminBusinessSort,
) {
  // Number each filtered result once in the directory's default name order.
  const rows = [...items]
    .sort((a, b) => collator.compare(a.name, b.name) || collator.compare(a.id, b.id))
    .map((item, index) => ({ item, number: items.length - index }));
  if (key === "name") return direction === "ascending" ? rows : rows.reverse();
  if (key === "number") return direction === "descending" ? rows : rows.reverse();
  const factor = direction === "ascending" ? 1 : -1;
  return rows.sort((a, b) => factor * collator.compare(a.item[key], b.item[key]));
}

type SortFields = Pick<BusinessListItem, "id" | "name" | "category" | "address" | "region" | "phone" | "contactPhone" | "website">;

function value(item: SortFields, key: BusinessSort["key"]) {
  if (key === "number") return item.category;
  if (key === "phone") return item.contactPhone || item.phone || "";
  return item[key] ?? "";
}

// The directory receives only viewer-visible values. Sort the entire result
// before paginating so the first item of page two has ordinal 21.
export function sortBusinesses<T extends SortFields>(items: T[], sort: BusinessSort) {
  const direction = sort.direction === "ascending" ? 1 : -1;
  const reverseNumbers = sort.key === "number" && direction < 0;
  const factor = sort.key === "number" ? -direction : direction;
  return [...items].sort((a, b) => {
    const left = value(a, sort.key);
    const right = value(b, sort.key);
    if (Boolean(left) !== Boolean(right)) return left ? -1 : 1;
    return factor * (collator.compare(left, right) || collator.compare(a.name, b.name) ||
      collator.compare(a.id, b.id));
  }).map((business, index) => ({
    business,
    number: reverseNumbers ? items.length - index : index + 1,
  }));
}
