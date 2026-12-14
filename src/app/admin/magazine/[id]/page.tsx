import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { AdminMagazineDetail } from "@/components/admin/admin-magazine-detail";
import { AdminMagazineForm } from "@/components/admin/admin-magazine-form";

export const dynamic = "force-dynamic";

export default async function AdminMagazineDetailPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ edit?: string }>;
}) {
  const { id } = await params;
  const issue = await prisma.magazineIssue.findUnique({ where: { id } });
  if (!issue) notFound();

  return (await searchParams).edit === "1"
    ? <AdminMagazineForm initial={issue} />
    : <AdminMagazineDetail issue={issue} />;
}
