"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect } from "react";
import { site } from "@/content/site";
import { stationIndex, stations } from "@/content/stations";

/**
 * Name in the corner, and a bar at the bottom for moving around the room.
 * In the overview it lists every spot; zoomed in, it flips to the previous
 * or next spot, like moving between presents in a game lobby.
 */
export function HUD() {
  const pathname = usePathname();
  const router = useRouter();
  const index = stationIndex(pathname);
  const focused = index >= 0;
  const n = stations.length;
  const prev = stations[(index - 1 + n) % n];
  const next = stations[(index + 1) % n];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea")) return;
      if (e.key === "ArrowLeft") router.push(focused ? prev.href : stations[0].href);
      if (e.key === "ArrowRight") router.push(focused ? next.href : stations[0].href);
      if (e.key === "Escape" && focused) router.push("/");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, focused, prev, next]);

  return (
    <>
      <Link
        href="/"
        className={`fixed left-6 top-6 z-30 items-center gap-3 ${focused ? "hidden md:flex" : "flex"}`}
      >
        <span className="grid h-10 w-10 place-items-center rounded-full bg-lily font-display text-sm font-extrabold text-navy">
          {site.initials}
        </span>
        <span className="font-display text-lg font-extrabold tracking-tight">{site.name}</span>
      </Link>

      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-10 flex justify-center px-4">
        <AnimatePresence mode="wait">
          {focused ? (
            <motion.nav
              key="flip"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              className="pointer-events-auto flex items-center gap-1 rounded-full bg-navy-deep/80 p-1.5 text-sm backdrop-blur"
            >
              <Link href={prev.href} className="rounded-full px-4 py-2 text-lily/70 transition hover:bg-lily/10 hover:text-lily">
                ← {prev.section}
              </Link>
              <Link href="/" className="rounded-full bg-lily px-4 py-2 font-semibold text-navy">
                {stations[index].section}
              </Link>
              <Link href={next.href} className="rounded-full px-4 py-2 text-lily/70 transition hover:bg-lily/10 hover:text-lily">
                {next.section} →
              </Link>
            </motion.nav>
          ) : (
            <motion.div
              key="all"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0, transition: { delay: 0.4 } }}
              exit={{ opacity: 0, y: 12 }}
              className="flex flex-col items-center gap-3"
            >
              <p className="text-xs text-lily/60">Click anything in the room</p>
              <nav className="pointer-events-auto flex flex-wrap justify-center gap-1 rounded-full bg-navy-deep/80 p-1.5 text-sm backdrop-blur">
                {stations.map((s) => (
                  <Link
                    key={s.href}
                    href={s.href}
                    className="rounded-full px-4 py-2 text-lily/80 transition hover:bg-lily hover:text-navy"
                  >
                    {s.section}
                  </Link>
                ))}
              </nav>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </>
  );
}
