import { connection } from "next/server";
import { AppInstall } from "@/components/mobile/app-install";
import { Header } from "@/components/layout/header";
import { Footer } from "@/components/layout/footer";
import { AnalyticsTracker } from "@/components/analytics/tracker";


export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  await connection();
  return (
    <>
      <AnalyticsTracker />
      <Header />
      <AppInstall />
      <main className="flex-1">{children}</main>
      <Footer />
    </>
  );
}
