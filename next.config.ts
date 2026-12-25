import type { NextConfig } from "next";

// Only the production branch of Workers Builds may default to indexable output.
if (process.env.WORKERS_CI === "1" && process.env.WORKERS_CI_BRANCH === "main") {
  process.env.NEXT_PUBLIC_BUILD_ENV ??= "production";
  process.env.NEXT_PUBLIC_SITE_URL ??= "https://marketplacelistingphotochecker.com";
}

const nextConfig: NextConfig = {
  output: "export",
  distDir: "dist",
  // Route contracts and canonical URLs are normalized to a trailing slash by
  // the engine, so the exported file layout has to match them exactly.
  trailingSlash: true,
  turbopack: {
    root: process.cwd(),
  },
  experimental: {
    cpus: 2,
  },
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
