"use client";

import Script from "next/script";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";

/**
 * Privacy-friendly visit counts (GoatCounter, 26lenkalaa.goatcounter.com): no
 * cookies, no personal data, no cross-site tracking. Each section (/about,
 * /projects/<slug>, ...) counts as a page view, so it shows which parts of the
 * room visitors actually open. The account code can be overridden at build
 * time with NEXT_PUBLIC_GOATCOUNTER (the deploy passes the repository variable
 * GOATCOUNTER_CODE, if set).
 */
const CODE = process.env.NEXT_PUBLIC_GOATCOUNTER || "26lenkalaa";

type GoatCounter = { count?: (vars: { path: string; title?: string }) => void; no_onload?: boolean };

const never = () => () => {};
/** Real visits only: not local builds, and not automated browsers (the site's own tests). */
function useCountable() {
  return useSyncExternalStore(
    never,
    () => !navigator.webdriver && !/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname),
    () => false,
  );
}

export function Analytics() {
  const pathname = usePathname();
  const first = useRef(true);
  const countable = useCountable();

  useEffect(() => {
    if (!CODE || !countable) return;
    // the script counts the first page itself; later ones are in-app navigations
    if (first.current) {
      first.current = false;
      return;
    }
    const gc = (window as unknown as { goatcounter?: GoatCounter }).goatcounter;
    gc?.count?.({ path: pathname, title: document.title });
  }, [pathname, countable]);

  if (!CODE || !countable) return null;
  return (
    <Script
      data-goatcounter={`https://${CODE}.goatcounter.com/count`}
      src="https://gc.zgo.at/count.js"
      strategy="afterInteractive"
    />
  );
}
