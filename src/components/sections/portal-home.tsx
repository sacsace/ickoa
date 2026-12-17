"use client";

import Link from "next/link";
import Image from "next/image";
import {
  BookOpen,
  Camera,
  Calendar,
  MessageSquare,
  Users,
  Compass,
  Newspaper,
  Building2,
  HeartHandshake,
  Info,
} from "lucide-react";
import { useLocale } from "@/components/providers/locale-provider";
import { MenuLink } from "@/components/layout/menu-link";
import { PortalBox } from "@/components/ui/portal-box";
import { Button } from "@/components/ui/button";
import { HeroSlider } from "@/components/sections/hero-slider";
import { MagazinePdfCoverLazy } from "@/components/magazine/magazine-pdf-cover-lazy";
import { GalleryThumbnail } from "@/components/gallery/gallery-thumbnail";
import type { HeroSlideData } from "@/data/hero";
import type { GalleryAlbumPreview } from "@/data/gallery";
import { magazineMeta, type MagazineIssue } from "@/data/dynamic-korean";
import { guideCategoryPath, guideDisplayName } from "@/data/guide";
import { noticeDateInput } from "@/lib/notice-date";

type NewsItem = {
  id: string;
  title: string;
  category: string;
  region: string;
  image: string | null;
  createdAt: Date | string;
};

type Board = {
  id: string;
  slug: string;
  name: string;
  icon: string | null;
  _count: { posts: number };
};

type Club = {
  id: string;
  slug: string;
  name: string;
  icon: string | null;
};

type GuideCategory = {
  id: string;
  name: string;
  nameEn?: string | null;
  slug: string;
  itemCount: number;
};

const shortcuts = [
  { href: "/news", key: "news", icon: Newspaper },
  { href: "/events", key: "events", icon: Calendar },
  { href: "/community", key: "community", icon: MessageSquare },
  { href: "/magazine", key: "magazine", icon: BookOpen },
  { href: "/gallery", key: "gallery", icon: Camera },
  { href: "/clubs", key: "clubs", icon: Users },
  { href: "/guide", key: "guide", icon: Compass },
  { href: "/business", key: "business", icon: Building2 },
  { href: "/about", key: "about", icon: Info },
  { href: "/donate", key: "donate", icon: HeartHandshake },
] as const;

export function PortalHome({
  news,
  notices,
  boards,
  clubs,
  guideCategories,
  magazines,
  heroSlides,
  galleryAlbums,
}: {
  news: NewsItem[];
  notices: Pick<NewsItem, "id" | "title" | "createdAt">[];
  boards: Board[];
  clubs: Club[];
  guideCategories: GuideCategory[];
  magazines: Pick<MagazineIssue, "id" | "volume" | "title" | "subtitle" | "publishedAt" | "coverImage" | "pdfUrl">[];
  heroSlides: HeroSlideData[];
  galleryAlbums: GalleryAlbumPreview[];
}) {
  const { t, locale } = useLocale();
  const isKo = locale === "ko";
  const magazineTitle = isKo ? magazineMeta.nameKo : magazineMeta.name;
  const dateLocale = isKo ? "ko-KR" : "en-IN";
  const timeZone = "Asia/Kolkata";
  const leadNews = news[0];
  const sideNews = news.slice(1, 6);
  const album = galleryAlbums[0];

  return (
    <div className="bg-background pb-10 pt-4 md:pt-5">
      <div className="mx-auto max-w-[1356px] space-y-4 px-4">
        {/* Top: banner + shortcuts — matched box height */}
        <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_280px]">
          <section className="portal-box overflow-hidden">
            <div className="relative h-[240px] w-full overflow-hidden sm:h-[288px] lg:h-[408px]">
              {heroSlides.length > 0 ? (
                <HeroSlider slides={heroSlides} variant="portal" />
              ) : (
                <div className="absolute inset-0 bg-gradient-to-br from-brand to-brand-dark" />
              )}

              {/* Compact caption strip — keeps most of the image visible */}
              <div className="absolute inset-x-0 bottom-0 z-[3] bg-gradient-to-t from-black/75 via-black/40 to-transparent px-4 pb-3 pt-12 md:px-5 md:pb-4">
                <div className="flex flex-wrap items-end justify-between gap-3">
                  <div className="min-w-0 max-w-xl">
                    <p className="text-[11px] font-semibold tracking-wide text-white/70">
                      KAIC · Chennai
                    </p>
                    <h1 className="mt-1 truncate text-lg font-bold tracking-tight text-white md:text-xl">
                      {t.hero.title}
                    </h1>
                    <p className="mt-1 line-clamp-1 text-[12px] text-white/85 md:text-[13px]">
                      {t.hero.description}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <Link href="/register">
                      <Button size="sm">
                        {t.hero.ctaJoin}
                      </Button>
                    </Link>
                    <Link href="/community" className="hidden sm:block">
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-white/40 bg-white/10 text-white hover:bg-white/20 hover:text-white"
                      >
                        {t.hero.ctaCommunity}
                      </Button>
                    </Link>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <PortalBox
            title={isKo ? "바로가기" : "Shortcuts"}
            bodyClassName="overflow-hidden p-1.5"
            className="lg:h-[408px]"
          >
            <div className="grid h-full grid-cols-5 gap-0.5 lg:grid-cols-2 lg:grid-rows-5">
              {shortcuts.map((item) => {
                const Icon = item.icon;
                return (
                  <MenuLink key={item.href} href={item.href} className="portal-shortcut">
                    <span className="portal-shortcut-icon">
                      <Icon className="h-4 w-4" />
                    </span>
                    <span className="text-[11px] font-medium leading-tight">{t.nav[item.key]}</span>
                  </MenuLink>
                );
              })}
            </div>
          </PortalBox>
        </div>

        {/* News + Announcements */}
        <div className="grid gap-4 lg:grid-cols-2">
          <PortalBox title={t.news.title} href="/news?type=news">
            {leadNews && (
              <Link
                href={`/news/${leadNews.id}`}
                className="group flex gap-3 border-b border-border p-3 hover:bg-muted"
              >
                {leadNews.image && (
                  <div className="relative h-[84px] w-[120px] shrink-0 overflow-hidden bg-muted">
                    <Image
                      src={leadNews.image}
                      alt=""
                      fill
                      className="object-cover"
                      sizes="120px"
                    />
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-brand">
                    {leadNews.category}
                  </p>
                  <h3 className="mt-1 line-clamp-2 text-[15px] font-bold leading-snug group-hover:text-brand">
                    {leadNews.title}
                  </h3>
                  <p className="mt-2 text-[12px] text-muted-foreground">
                    {new Date(leadNews.createdAt).toLocaleDateString(dateLocale, { timeZone })}
                  </p>
                </div>
              </Link>
            )}
            <ul>
              {sideNews.map((item) => (
                <li key={item.id}>
                  <Link href={`/news/${item.id}`} className="portal-list-item">
                    <span className="line-clamp-1 flex-1 text-[13px] font-medium group-hover:text-brand">
                      {item.title}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {new Date(item.createdAt).toLocaleDateString(dateLocale, {
                        timeZone,
                        month: "2-digit",
                        day: "2-digit",
                      })}
                    </span>
                  </Link>
                </li>
              ))}
              {news.length === 0 && (
                <li className="px-4 py-6 text-center text-sm text-muted-foreground">
                  {isKo ? "등록된 뉴스가 없습니다." : "No news articles have been posted yet."}
                </li>
              )}
            </ul>
          </PortalBox>

          <PortalBox
            title={isKo ? "공지사항" : "Announcements"}
            href="/news?type=notice"
            moreLabel={isKo ? "더보기" : "View all"}
            className="portal-notices"
          >
            <ul>
              {notices.map((notice) => (
                <li key={notice.id}>
                  <Link
                    href={`/news/${notice.id}`}
                    className="portal-list-item group min-h-12 scroll-mt-44"
                  >
                    <span className="line-clamp-2 min-w-0 flex-1 break-words text-[13px] font-medium group-hover:text-brand">
                      {notice.title}
                    </span>
                    <time
                      dateTime={noticeDateInput(notice.createdAt)}
                      className="shrink-0 text-[11px] tabular-nums text-muted-foreground"
                    >
                      {new Date(notice.createdAt).toLocaleDateString(dateLocale, {
                        timeZone,
                        year: "numeric",
                        month: "2-digit",
                        day: "2-digit",
                      })}
                    </time>
                  </Link>
                </li>
              ))}
              {notices.length === 0 && (
                <li className="px-4 py-6 text-center text-sm text-muted-foreground">
                  {isKo ? "등록된 공지사항이 없습니다." : "No announcements yet."}
                </li>
              )}
            </ul>
          </PortalBox>
        </div>

        {/* Magazine + Gallery */}
        <div className="grid gap-4 md:grid-cols-2">
          <PortalBox title={magazineTitle} href="/magazine" bodyClassName="flex flex-col">
            {magazines.length > 0 ? (
              <ul className="grid flex-1 auto-rows-fr grid-cols-1 gap-px bg-border sm:grid-cols-2">
                {magazines.map((issue) => (
                  <li key={issue.id} className="@container min-w-0 bg-card last:odd:col-span-full">
                    <Link
                      href={`/magazine/${issue.id}`}
                      className="group flex h-full items-center gap-3 p-3 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand @max-[16rem]:flex-col @max-[16rem]:text-center lg:p-4"
                    >
                      <div className="relative aspect-[5/7] w-[32%] max-w-[136px] shrink-0 overflow-hidden border border-border bg-white md:w-[44%] @max-[16rem]:w-20">
                        <MagazinePdfCoverLazy
                          defer
                          slug={issue.id}
                          pdfUrl={issue.pdfUrl}
                          coverImage={issue.coverImage}
                          alt={`Vol.${issue.volume}`}
                          sizes="136px"
                        />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold tabular-nums text-brand">
                          VOL.{issue.volume} · {issue.publishedAt}
                        </p>
                        <h3 className="mt-2 line-clamp-3 break-keep text-[15px] font-bold leading-snug [overflow-wrap:anywhere] group-hover:text-brand">
                          {issue.title && issue.title !== magazineMeta.nameKo ? issue.title : magazineTitle}
                        </h3>
                        <p className="mt-1 line-clamp-2 break-keep text-[13px] text-muted-foreground [overflow-wrap:anywhere]">
                          {issue.subtitle}
                        </p>
                        <span className="mt-3 inline-block text-xs font-semibold text-brand group-hover:underline">
                          {isKo ? "회보 보기" : "Read issue"}
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                {isKo ? "등록된 한인회보가 없습니다." : "No magazine issues are available yet."}
              </p>
            )}
          </PortalBox>

          <PortalBox title={t.gallery.title} href="/gallery">
            {album ? (
              <Link href={`/gallery/${album.id}`} className="block p-3 hover:bg-muted">
                <div className="relative aspect-[16/9] overflow-hidden bg-muted">
                  <GalleryThumbnail
                    src={album.cover}
                    alt={locale === "ko" ? album.title : album.titleEn}
                    fill
                    className="object-cover"
                    sizes="(max-width: 767px) 100vw, (max-width: 1340px) 50vw, 630px"
                  />
                </div>
                <div className="mt-3 flex items-center justify-between gap-2 px-1">
                  <p className="truncate text-[14px] font-bold">
                    {locale === "ko" ? album.title : album.titleEn}
                  </p>
                  <span className="shrink-0 text-[12px] text-muted-foreground">
                    {album.albumDate && <time dateTime={album.albumDate}>{album.albumDate} · </time>}
                    {album.photoCount}{isKo ? "개" : " items"}
                  </span>
                </div>
              </Link>
            ) : (
              <p className="px-4 py-8 text-center text-sm text-muted-foreground">
                {isKo ? "등록된 앨범이 없습니다." : "No photo albums have been posted yet."}
              </p>
            )}
            {galleryAlbums.length > 1 && (
              <div className="grid grid-cols-4 gap-2 border-t border-border p-3">
                {galleryAlbums.slice(1, 5).map((item) => (
                  <Link
                    key={item.id}
                    href={`/gallery/${item.id}`}
                    className="relative aspect-square overflow-hidden bg-muted"
                  >
                    <GalleryThumbnail
                      src={item.cover}
                      alt=""
                      fill
                      className="object-cover"
                      sizes="80px"
                    />
                  </Link>
                ))}
              </div>
            )}
          </PortalBox>
        </div>

        {/* Community + Clubs + Guide */}
        <div className="grid gap-4 lg:grid-cols-3">
          <PortalBox title={t.community.title} href="/community">
            <ul>
              {boards.map((board) => (
                <li key={board.id}>
                  <Link href={`/community/${board.slug}`} className="portal-list-item">
                    <span className="flex-1 text-[13px] font-medium">{board.name}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {board._count.posts}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </PortalBox>

          <PortalBox title={t.clubs.title} href="/clubs">
            <ul>
              {clubs.slice(0, 8).map((club) => (
                <li key={club.id}>
                  <Link href={`/clubs/${club.slug}`} className="portal-list-item">
                    <span className="flex-1 text-[13px] font-medium">{club.name}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </PortalBox>

          <PortalBox title={t.guide.title} href="/guide">
            <ul>
              {guideCategories.slice(0, 8).map((category) => (
                <li key={category.id}>
                  <Link
                    href={guideCategoryPath(category)}
                    className="portal-list-item"
                  >
                    <span className="line-clamp-1 flex-1 text-[13px] font-medium">
                      {guideDisplayName(category.name)}
                    </span>
                    <span className="shrink-0 text-[11px] text-muted-foreground">
                      {category.itemCount}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </PortalBox>
        </div>

        {/* About strip */}
        <PortalBox title={t.about.title} href="/about">
          <div className="grid gap-0 md:grid-cols-[1.2fr_1fr]">
            <div className="border-b border-border p-4 md:border-b-0 md:border-r">
              <p className="text-[13px] leading-relaxed text-muted-foreground">
                2000년부터 첸나이에 모인 한인 가족들. 한인회는 문화 행사, 동호회,
                신규 주재원 환영까지 — 낯선 땅에서 서로의 이웃이 되어 왔습니다.
              </p>
              <div className="mt-4 flex gap-6 text-[13px]">
                <div>
                  <p className="text-muted-foreground">역사</p>
                  <p className="font-bold text-brand">25+년</p>
                </div>
                <div>
                  <p className="text-muted-foreground">교민</p>
                  <p className="font-bold text-brand">5000+</p>
                </div>
                <div>
                  <p className="text-muted-foreground">동호회</p>
                  <p className="font-bold text-brand">12</p>
                </div>
              </div>
            </div>
            <ul>
              {[
                { href: "/about/history", label: t.about.history },
                { href: "/about/leadership", label: t.about.leadership },
                { href: "/about/bylaws", label: t.about.bylaws },
                { href: "/about/reports", label: t.about.reports },
              ].map((item) => (
                <li key={item.href}>
                  <Link href={item.href} className="portal-list-item">
                    <span className="flex-1 text-[13px] font-medium">{item.label}</span>
                    <span className="text-[12px] text-muted-foreground">›</span>
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </PortalBox>
      </div>
    </div>
  );
}
