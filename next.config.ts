import type { NextConfig } from "next";
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, sep } from "node:path";

// On GitHub Pages the site lives under /personal-website/, so the deploy
// workflow sets PAGES_BASE_PATH. Locally it's empty and the site is at /.
const basePath = process.env.PAGES_BASE_PATH ?? "";

// The room's models, light maps and textures keep the same file names from deploy to
// deploy, so a browser (or GitHub's cache, which keeps files for 10 minutes)
// could pair new code with an old copy. A short hash of each file's contents
// goes on its URL (see src/lib/assets.ts), so a changed file is always fetched
// fresh and an unchanged one stays cached.
function assetVersions() {
  const versions: Record<string, string> = {};
  for (const dir of ["models", "lightmaps", "textures"]) {
    // including subfolders (lightmaps/props)
    for (const file of readdirSync(join("public", dir), { recursive: true }) as string[]) {
      const path = join("public", dir, file);
      if (!statSync(path).isFile()) continue;
      const hash = createHash("sha1").update(readFileSync(path)).digest("hex");
      versions[`/${dir}/${file.split(sep).join("/")}`] = hash.slice(0, 10);
    }
  }
  return versions;
}

const nextConfig: NextConfig = {
  // Build plain static files (into /out) that GitHub Pages can serve.
  output: "export",
  basePath,
  // /about/ -> about/index.html, which static hosts serve without rewrites.
  trailingSlash: true,
  images: { unoptimized: true },
  // Lets plain links to files in /public (like the resume PDF) add the base path.
  env: { NEXT_PUBLIC_BASE_PATH: basePath, NEXT_PUBLIC_ASSET_VERSIONS: JSON.stringify(assetVersions()) },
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
