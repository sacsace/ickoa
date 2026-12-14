import type { NextConfig } from "next";
import path from "path";
import { fileURLToPath } from "url";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));
// Admin requests pass through the proxy before reaching the action. Leave
// room for multipart fields around a 25 MiB cover. PDFs use smaller parts.
const adminBodyLimit = "26mb";

const nextConfig: NextConfig = {
  turbopack: {
    root: projectRoot,
  },
  experimental: {
    proxyClientMaxBodySize: adminBodyLimit,
    serverActions: {
      bodySizeLimit: adminBodyLimit,
    },
  },
  // Serve uploaded media from volume before public/ static 404s.
  // Gallery page routes (/gallery, /gallery/[slug]) are excluded by file-ext match.
  async rewrites() {
    return {
      beforeFiles: [
        // Files added to the volume after Next.js starts are absent from its public file list.
        {
          source: "/magazine/:file([^/]+\\.[a-zA-Z]+)",
          destination: "/api/magazine/:file",
        },
        {
          source: "/history/:path*",
          destination: "/api/history/:path*",
        },
        {
          source:
            "/gallery/:file([^/]+\\.(?:jpe?g|png|webp|gif|JPE?G|PNG|WEBP|GIF))",
          destination: "/api/gallery/:file",
        },
      ],
    };
  },
  images: {
    qualities: [75, 90],
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
      },
    ],
  },
};

export default nextConfig;
