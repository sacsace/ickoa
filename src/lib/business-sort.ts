import type { BusinessListItem } from "@/components/business/business-directory-table";

export type BusinessSort = {
  key: "number" | "category" | "name" | "address" | "region" | "phone" | "website";
  direction: "ascending" | "descending";
};

export const defaultBusinessSort: BusinessSort = { key: "category", direction: "descending" };
const collator = new Intl.Collator("ko-KR", { numeric: true, sensitivity: "base" });

function value(item: BusinessListItem, key: BusinessSort["key"]) {
  if (key === "number") return item.category;
  if (key === "phone") return item.contactPhone || item.phone || "";
  return item[key] ?? "";
}

// The directory receives only viewer-visible values. Sort the entire result
// before paginating so the first item of page two has ordinal 21.
export function sortBusinesses(items: BusinessListItem[], sort: BusinessSort) {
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
