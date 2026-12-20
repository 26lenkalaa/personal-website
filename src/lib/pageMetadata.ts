import type { Metadata } from "next";
import { site } from "@/content/site";

/** The site-wide description, also used by pages that have no summary of their own. */
export const siteDescription = `${site.name}: ${site.tagline}`;

// The shared link-preview image (src/app/opengraph-image.jpg). Named here because
// a page that sets openGraph replaces the layout's, image included.
const image = {
  url: `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/opengraph-image.jpg`,
  width: 1200,
  height: 630,
  alt: `${site.brand}: ${site.name}'s portfolio, a 3D soccer locker room`,
};

/**
 * Title, description and link-preview tags for one page. Without this, pages
 * inherited the home page's preview title ("Abhi's Clubhouse") and URL, so a
 * shared link to /resume/ previewed as the home page.
 */
export function pageMetadata(title: string, path: string, description = siteDescription): Metadata {
  const full = `${title} · ${site.brand}`;
  const url = new URL(path.replace(/^\//, ""), site.url).href;
  return {
    title,
    description,
    openGraph: { type: "website", siteName: site.brand, url, title: full, description, images: [image] },
    twitter: { card: "summary_large_image", title: full, description, images: [image] },
  };
}
