import type { Metadata } from "next";
import { site } from "@/content/site";

export const siteDescription = site.tagline;

const image = {
  url: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/opengraph-image.jpg`,
  width: 1200,
  height: 630,
  alt: `${site.name}, in white on black, beside a stand of reeds with one drawn in blue`,
};

/** A page's full address on the live site, with the GitHub Pages base path and trailing slash. */
export function siteUrl(path: string) {
  return new URL(path === "/" ? "" : `${path.replace(/^\//, "")}/`, site.url).href;
}

/** Title, description, canonical address and link-preview tags for one page. */
export function pageMetadata(path: string, title?: string, description = siteDescription): Metadata {
  const full = title ? `${title}, by ${site.name}` : site.name;
  const url = siteUrl(path);
  return {
    title: full,
    description,
    alternates: { canonical: url },
    openGraph: { type: "website", siteName: site.name, url, title: full, description, images: [image] },
    twitter: { card: "summary_large_image", title: full, description, images: [image] },
  };
}
