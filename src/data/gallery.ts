export type GalleryPhoto = {
  id: string;
  src: string;
  caption: string;
  date?: string;
};

export type GalleryAlbum = {
  mine?: boolean;
  id: string;
  albumDate?: string;
  title: string;
  titleEn: string;
  description: string;
  descriptionEn: string;
  cover: string;
  category: "life" | "korea" | "ickoa" | "clubs";
  photos: GalleryPhoto[];
};

export type GalleryAlbumPreview = Omit<GalleryAlbum, "photos"> & { photoCount: number };

/** KAIC 앨범 — 첸나이 한인 생활 & 한국 대표 행사 (로컬 이미지 사용) */
export const galleryAlbums: GalleryAlbum[] = [
  {
    id: "chennai-life",
    title: "첸나이, 우리가 사는 곳",
    titleEn: "Living in Chennai",
    description: "OMR 아파트, 국제학교, 주말 장보기 — 첸나이에서의 한인 가족 일상",
    descriptionEn: "Daily life of Korean families in Chennai — schools, markets, and neighborhoods",
    cover: "/image/chennai-life-1.jpg",
    category: "life",
    photos: [
      { id: "1", src: "/image/chennai-life-1.jpg", caption: "첸나이 일상", date: "2026-05" },
      { id: "2", src: "/image/chennai-life-2.jpg", caption: "주거·생활 풍경", date: "2026-04" },
      { id: "3", src: "/image/hero-community.jpg", caption: "한인 커뮤니티", date: "2026-03" },
      { id: "4", src: "/magazine/golf-tournament-2022.jpg", caption: "교민 행사", date: "2026-02" },
      { id: "5", src: "/image/golf-officials.jpg", caption: "한인회 활동", date: "2026-01" },
      { id: "6", src: "/magazine/dynamic-korean-cover-vol17.png", caption: "한인회보", date: "2025-12" },
    ],
  },
  {
    id: "ickoa-events",
    title: "한인회와 함께한 순간",
    titleEn: "KAIC Moments",
    description: "2014년 등록 이래, 첸나이한인회가 만들어온 교민 공동체의 기록",
    descriptionEn: "Community milestones since KAIC's registration in Chennai, 2014",
    cover: "/image/hero-community.jpg",
    category: "ickoa",
    photos: [
      { id: "1", src: "/image/hero-community.jpg", caption: "2022 첸나이 한인 골프대회", date: "2022-12" },
      { id: "2", src: "/image/golf-officials.jpg", caption: "골프대회 운영진", date: "2022-12" },
      { id: "3", src: "/magazine/golf-tournament-2022.jpg", caption: "골프대회 현장", date: "2022-12" },
      { id: "4", src: "/image/chennai-life-1.jpg", caption: "회원 가족 모임", date: "2025-11" },
      { id: "5", src: "/image/chennai-life-2.jpg", caption: "교민 교류", date: "2025-10" },
      { id: "6", src: "/magazine/dynamic-korean-cover-vol17.png", caption: "DYNAMIC KOREAN", date: "2025-09" },
    ],
  },
  {
    id: "clubs-sports",
    title: "동호회, 함께 땀 흘리는 날",
    titleEn: "Clubs & Sports",
    description: "골프, 축구, 농구, 배드민턴 — 첸나이 교민 동호회 활동",
    descriptionEn: "Golf, soccer, basketball, badminton — KAIC club activities",
    cover: "/magazine/golf-tournament-2022.jpg",
    category: "clubs",
    photos: [
      { id: "1", src: "/magazine/golf-tournament-2022.jpg", caption: "골프 동호회", date: "2026-04" },
      { id: "2", src: "/image/golf-officials.jpg", caption: "골프 운영진", date: "2026-03" },
      { id: "3", src: "/image/hero-community.jpg", caption: "한인회 스포츠 행사", date: "2026-02" },
      { id: "4", src: "/image/chennai-life-1.jpg", caption: "주말 활동", date: "2026-01" },
      { id: "5", src: "/image/chennai-life-2.jpg", caption: "야외 모임", date: "2025-12" },
      { id: "6", src: "/magazine/dynamic-korean-cover-vol17.png", caption: "동호회 소식", date: "2025-11" },
    ],
  },
];

export const heroBanners = [
  {
    id: "1",
    image: "/image/hero-community.jpg",
    title: "2022 첸나이 한인 골프대회 & 송년의 밤",
    tag: "KAIC",
  },
  {
    id: "2",
    image: "/magazine/dynamic-korean-cover-vol17.png",
    title: "DYNAMIC KOREAN — 한인회보",
    tag: "Magazine",
  },
  {
    id: "3",
    image: "/magazine/golf-tournament-2022.jpg",
    title: "골프대회 @ Chennai",
    tag: "Event",
  },
  {
    id: "4",
    image: "/image/chennai-life-1.jpg",
    title: "Chennai — Our Home",
    tag: "Life",
  },
];

/** Hero background video — community / city (fallback to poster) */
export const HERO_VIDEO =
  "https://videos.pexels.com/video-files/6774643/6774643-hd_1920_1080_25fps.mp4";
export const HERO_VIDEO_POSTER = "/image/hero-community.jpg";

export function getAlbumById(id: string) {
  return galleryAlbums.find((a) => a.id === id);
}
