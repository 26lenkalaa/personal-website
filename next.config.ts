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

// A tiny copy of each still of the room (public/stills), a few dozen pixels
// wide, for the page's HTML to show, blurred, from the very first paint while
// the real picture downloads (see StillRoom). Made from the stills at every
// build, so it follows them when they're re-captured. Uses sharp, which
// Next.js installs; without it the pages just go without.
async function stillPlaceholders() {
  const placeholders: Record<string, string> = {};
  try {
    const { default: sharp } = await import("sharp");
    const manifest = JSON.parse(readFileSync(join("public", "stills", "manifest.json"), "utf8")) as {
      sets: Record<string, { images: Record<string, string> }>;
    };
    for (const [set, { images }] of Object.entries(manifest.sets)) {
      for (const [key, file] of Object.entries(images)) {
        // about 600 pixels either way: 32x20 for the wide pictures, 18x39 for the tall
        const image = sharp(join("public", "stills", file)).resize({ width: set === "phone" ? 18 : 32 });
        placeholders[`${set}/${key}`] = (await image.webp({ quality: 70, smartSubsample: true }).toBuffer()).toString("base64");
      }
    }
  } catch (error) {
    console.warn("No placeholders for the stills:", error);
  }
  return placeholders;
}

const nextConfig: NextConfig = {
  // Build plain static files (into /out) that GitHub Pages can serve.
  output: "export",
  basePath,
  // /about/ -> about/index.html, which static hosts serve without rewrites.
  trailingSlash: true,
  images: { unoptimized: true },
  // Lets plain links to files in /public (like the resume PDF) add the base path.
  // (The stills' placeholders join these below.)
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

export default async function config(): Promise<NextConfig> {
  return { ...nextConfig, env: { ...nextConfig.env, NEXT_PUBLIC_STILL_PLACEHOLDERS: JSON.stringify(await stillPlaceholders()) } };
}
