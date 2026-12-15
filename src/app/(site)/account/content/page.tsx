import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui/page-header";
import { MyContent } from "@/components/account/my-content";
import { getMyContent } from "@/lib/my-content";
import { createMetadata } from "@/lib/seo";

export const metadata = createMetadata({
  title: "내 등록 내역", path: "/account/content", noIndex: true,
});

export default async function MyContentPage() {
  const data = await getMyContent();
  if (!data) redirect("/login?callbackUrl=%2Faccount%2Fcontent");
  return (
    <>
      <PageHeader title="내 등록 내역" backHref="/account" backLabel="내 정보" />
      <div className="mx-auto max-w-[1100px] px-4 py-8 md:px-6">
        <MyContent {...data} />
      </div>
    </>
  );
}
