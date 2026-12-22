import type { MetadataRoute } from "next";
import { site } from "@/content/site";

// Written to out/robots.txt by the static export.
export const dynamic = "force-static";

// Crawlers only read robots.txt at the root of a host, and this site is a
// GitHub Pages project site under /personal-website/, so this copy mainly
// points at the sitemap (which can also be submitted to search consoles).
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/" },
    sitemap: new URL("sitemap.xml", site.url).href,
  };
}
