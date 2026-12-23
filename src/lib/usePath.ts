"use client";

import { usePathname } from "next/navigation";

/**
 * The current path without a trailing slash ("/projects/tabet/" -> "/projects/tabet").
 * The static export uses trailing slashes, so compare paths through this.
 * GitHub Pages serves each page at its index.html too ("/about/index.html",
 * "/index.html"): that's the same page, so it's the same path here. (Read as
 * a different one, the room under the page differed from the page's HTML,
 * React error #418, and the simple view and a shared post started the room.)
 */
export function usePath() {
  const pathname = usePathname();
  return pathname.replace(/\/index\.html$/, "/").replace(/\/+$/, "") || "/";
}
