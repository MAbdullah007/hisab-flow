import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "export",
  basePath: "/hisab-flow",
  images: {
    unoptimized: true,
  },
  // CSS comes inside the HTML (no extra render-blocking request on a first visit; the service worker
  // caches the HTML for every later open anyway).
  experimental: {
    inlineCss: true,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
