import { redirect } from "next/navigation";
import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { PushSettings } from "@/components/mobile/push-settings";
import { AccountForm } from "@/components/account/account-form";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { getAdminUser, getSiteUser } from "@/lib/session-kind";
import { createMetadata } from "@/lib/seo";

export const metadata = createMetadata({
  title: "내 정보",
  description: "회원 정보 수정",
  path: "/account",
  noIndex: true,
});

export const dynamic = "force-dynamic";

export default async function AccountPage() {
  const session = await auth();
  // 사이트 세션 우선, 없으면 관리자 세션으로 동일 계정 프로필 허용
  const portalUser = getSiteUser(session) ?? getAdminUser(session);
  if (!portalUser) {
    redirect(`/login?callbackUrl=${encodeURIComponent("/account")}`);
  }

  const user = await prisma.user.findUnique({
    where: { id: portalUser.id },
    select: {
      name: true,
      nameEn: true,
      email: true,
      loginId: true,
      phone: true,
      address: true,
      company: true,
      jobTitle: true,
      image: true,
    },
  });
  if (!user) redirect("/login");

  return (
    <>
      <PageHeader title="내 정보" subtitle="회원 정보를 확인하고 수정할 수 있습니다" />
      <div className="mx-auto max-w-7xl px-4 py-8 md:px-6 lg:px-8">
        <Link href="/account/content" className="mb-5 flex items-center justify-between border border-border bg-card px-5 py-4 font-semibold hover:bg-muted">
          내 등록 내역
          <ChevronRight className="size-4" />
        </Link>
        {getSiteUser(session) && <PushSettings />}
        <AccountForm
          initial={{
            name: user.name ?? "",
            nameEn: user.nameEn ?? "",
            email: user.email ?? "",
            loginId: user.loginId,
            phone: user.phone ?? "",
            address: user.address ?? "",
            company: user.company ?? "",
            jobTitle: user.jobTitle ?? "",
            image: user.image,
          }}
        />
      </div>
    </>
  );
}
