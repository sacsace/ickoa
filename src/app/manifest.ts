import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "첸나이 한인회 · Korean Association in Chennai",
    short_name: "KAIC",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#1b2f44",
    lang: "ko",
    icons: [
      { src: "/app-icons/kaic-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/app-icons/kaic-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
    ],
  };
}
