import { connection } from "next/server";
import { unstable_cache } from "next/cache";
import { createMetadata, DEFAULT_DESCRIPTION, SITE_NAME, SITE_TAGLINE, SITE_TAGLINE_EN } from "@/lib/seo";
import { PortalHome } from "@/components/sections/portal-home";
import { getLatestMagazineIssue } from "@/lib/magazine-data";
import { HOME_CACHE_TAG } from "@/lib/home-cache";
import { getActiveHeroSlides } from "@/lib/hero-data";
import { getGalleryAlbumPreviews } from "@/lib/gallery-data";
import {
  getNews,
  getBoards,
  getEvents,
  getClubs,
  getGuideCategories,
} from "@/lib/data";

/** 공개 홈 — 요청마다 DB 전체 재조회하지 않음 */
const getHomeData = unstable_cache(async () => Promise.all([
  getNews(6),
  getBoards(8),
  getEvents(6, true),
  getClubs(8),
  getGuideCategories(),
  getLatestMagazineIssue(),
  getActiveHeroSlides(),
  getGalleryAlbumPreviews(5),
]), ["public-home-v2"], { revalidate: 60, tags: [HOME_CACHE_TAG] });

export const metadata = {
  ...createMetadata({
    title: "\ud648",
    description: DEFAULT_DESCRIPTION,
    path: "/",
  }),
  title: {
    absolute: `${SITE_NAME} | ${SITE_TAGLINE} - ${SITE_TAGLINE_EN}`,
  },
};

export default async function Home() {
  await connection();
  const [
    news,
    boards,
    events,
    clubs,
    guideCategories,
    featuredMagazine,
    heroSlides,
    galleryAlbums,
  ] = await getHomeData();

  return (
    <PortalHome
      news={news}
      boards={boards}
      events={events}
      clubs={clubs}
      guideCategories={guideCategories}
      magazine={featuredMagazine}
      heroSlides={heroSlides}
      galleryAlbums={galleryAlbums}
    />
  );
}
