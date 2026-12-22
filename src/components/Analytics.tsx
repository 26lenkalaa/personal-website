"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

/**
 * Privacy-friendly visit counts (GoatCounter): no cookies, no personal data,
 * no cross-site tracking, and it honours Do Not Track. Off unless the site is
 * built with NEXT_PUBLIC_GOATCOUNTER set to the account's code (the "xyz" in
 * xyz.goatcounter.com); the deploy reads it from the repository variable
 * GOATCOUNTER_CODE. Each section (/about, /projects/<slug>, ...) counts as a
 * page view, so it shows which parts of the room visitors actually open.
 */
const CODE = process.env.NEXT_PUBLIC_GOATCOUNTER;

type GoatCounter = { count?: (vars: { path: string; title?: string }) => void; no_onload?: boolean };

export function Analytics() {
  const pathname = usePathname();
  const first = useRef(true);

  useEffect(() => {
    if (!CODE) return;
    // the script counts the first page itself; later ones are in-app navigations
    if (first.current) {
      first.current = false;
      return;
    }
    const gc = (window as unknown as { goatcounter?: GoatCounter }).goatcounter;
    gc?.count?.({ path: pathname, title: document.title });
  }, [pathname]);

  if (!CODE) return null;
  return (
    <Script
      data-goatcounter={`https://${CODE}.goatcounter.com/count`}
      src="https://gc.zgo.at/count.js"
      strategy="afterInteractive"
    />
  );
}
