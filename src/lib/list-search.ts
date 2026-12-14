export type ListParams = { q?: string | string[] };

export function listQuery({ q }: ListParams) {
  return (Array.isArray(q) ? q[0] : q)?.trim() ?? "";
}

export function matchesQuery(query: string, ...fields: (string | number | null | undefined)[]) {
  const term = query.trim().toLowerCase();
  return !term || fields.some((field) => field != null && String(field).toLowerCase().includes(term));
}

// Prisma의 PostgreSQL contains 필터는 LIKE 패턴을 사용한다.
export function containsText(query: string) {
  return { contains: query.trim().replace(/[\\%_]/g, "\\$&"), mode: "insensitive" as const };
}
