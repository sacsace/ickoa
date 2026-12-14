import { AdminAnalyticsClient } from "@/components/admin/admin-analytics";
import { getAnalyticsSummary } from "@/lib/analytics-data";
import { listQuery, type ListParams } from "@/lib/list-search";

export const dynamic = "force-dynamic";

export default async function AdminAnalyticsPage({ searchParams }: { searchParams: Promise<ListParams> }) {
  const data = await getAnalyticsSummary();
  return <AdminAnalyticsClient data={data} query={listQuery(await searchParams)} />;
}
