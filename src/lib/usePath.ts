"use client";

import { usePathname } from "next/navigation";

/**
 * The current path without a trailing slash ("/projects/tabet/" -> "/projects/tabet").
 * The static export uses trailing slashes, so compare paths through this.
 */
export function usePath() {
  const pathname = usePathname();
  return pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
}
