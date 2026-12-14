import { getAdminNewsForEdit } from "@/lib/admin-news";
import { AdminNewsForm } from "@/components/admin/admin-news-form";

export const dynamic = "force-dynamic";

export default async function AdminNewsEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AdminNewsForm type="news" initial={await getAdminNewsForEdit(id, "news")} />;
}
