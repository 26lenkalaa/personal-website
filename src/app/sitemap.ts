import type { MetadataRoute } from "next";
import { posts } from "@/content/posts";
import { siteUrl } from "@/lib/pageMetadata";

// Written to out/sitemap.xml by the static export.
export const dynamic = "force-static";

export default function sitemap(): MetadataRoute.Sitemap {
  return ["/", ...posts.map((p) => `/blog/${p.slug}`)].map((path) => ({ url: siteUrl(path) }));
}
