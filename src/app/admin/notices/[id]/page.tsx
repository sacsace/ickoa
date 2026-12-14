import { AdminNewsForm } from "@/components/admin/admin-news-form";
import { getAdminNewsForEdit } from "@/lib/admin-news";

export default async function AdminNoticeEditPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <AdminNewsForm type="notice" initial={await getAdminNewsForEdit(id, "notice")} />;
}
