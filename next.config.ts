import type { NextConfig } from "next";

// On GitHub Pages the site lives under /personal-website/, so the deploy
// workflow sets PAGES_BASE_PATH. Locally it's empty and the site is at /.
const basePath = process.env.PAGES_BASE_PATH ?? "";

const nextConfig: NextConfig = {
  // Build plain static files (into /out) that GitHub Pages can serve.
  output: "export",
  basePath,
  // /simple/ -> simple/index.html, which static hosts serve without rewrites.
  trailingSlash: true,
  images: { unoptimized: true },
  // Lets plain links to files in /public (like the resume PDF) add the base path.
  env: { NEXT_PUBLIC_BASE_PATH: basePath },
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
