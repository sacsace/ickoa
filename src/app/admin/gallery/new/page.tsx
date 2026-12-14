import { prisma } from "@/lib/prisma";
import { AdminGalleryForm } from "@/components/admin/admin-gallery-form";
import { noticeDateInput as indiaDateInput } from "@/lib/notice-date";

export const dynamic = "force-dynamic";

export default async function AdminGalleryNewPage() {
  const categories = await prisma.galleryCategory.findMany({
    orderBy: [{ order: "asc" }, { name: "asc" }],
    select: { id: true, name: true, slug: true },
  });
  return <AdminGalleryForm categories={categories} today={indiaDateInput(new Date())} />;
}
