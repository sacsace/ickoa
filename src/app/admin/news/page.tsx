import { getAdminNews } from "@/lib/admin-news";
import { AdminNewsList } from "@/components/admin/admin-news-list";

export const dynamic = "force-dynamic";

export default async function AdminNewsPage() {
  return <AdminNewsList type="news" news={await getAdminNews("news")} />;
}
