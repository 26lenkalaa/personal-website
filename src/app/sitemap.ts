import type { MetadataRoute } from "next";
import { site } from "@/content/site";
import { sitePaths, siteUrl } from "./sitePaths";

// Written to out/sitemap.xml by the static export.
export const dynamic = "force-static";

/** Every page, at its full address on the live site (base path included). */
export default function sitemap(): MetadataRoute.Sitemap {
  return sitePaths.map((path) => ({
    url: siteUrl(path, site.url),
    changeFrequency: "monthly",
    priority: path === "/" ? 1 : path.split("/").length > 2 ? 0.6 : 0.8,
  }));
}
