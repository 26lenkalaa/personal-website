import { posts } from "@/content/posts";
import { projects } from "@/content/projects";
import { site } from "@/content/site";
import { stations } from "@/content/stations";

/**
 * Every page on the site, without the trailing slash, in the order a visitor
 * meets them: the room, each spot (with its projects or posts under it), then
 * the simple view. The sitemap lists these, and the HUD treats any other
 * address as "not found".
 */
export const sitePaths: string[] = [
  "/",
  ...stations.flatMap((s) => [
    s.href,
    ...(s.href === "/projects" ? projects.map((p) => `/projects/${p.slug}`) : []),
    ...(s.href === "/blog" ? posts.map((p) => `/blog/${p.slug}`) : []),
  ]),
  "/simple",
];

/** A page's full address on the live site (with the GitHub Pages base path and trailing slash). */
export function siteUrl(path: string, base: string) {
  return new URL(path === "/" ? "" : `${path.replace(/^\//, "")}/`, base).href;
}

/**
 * The page's canonical address, for its metadata. The same page is reachable
 * as /about/, /about/index.html, /about//, /about/?utm_source=…; this tells
 * search engines which one to list.
 */
export function canonical(path: string) {
  return { alternates: { canonical: siteUrl(path, site.url) } };
}
