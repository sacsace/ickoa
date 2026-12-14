import { AdminNewsList } from "@/components/admin/admin-news-list";
import { getAdminNews } from "@/lib/admin-news";

export default async function AdminNoticesPage() {
  return <AdminNewsList type="notice" news={await getAdminNews("notice")} />;
}
