"use client";

import { usePath } from "@/lib/usePath";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Clipboard } from "@/components/Clipboard";
import { site } from "@/content/site";
import { stationIndex, stations } from "@/content/stations";
import { Arrow } from "@/components/Arrow";

/**
 * Name in the corner, and a bar at the bottom for moving around the room.
 * In the overview it lists every spot; zoomed in, it flips to the previous
 * or next spot, like moving between presents in a game lobby.
 */
export function HUD() {
  const pathname = usePath();
  const router = useRouter();
  // "Abhi's Clubhouse" -> "Abhi's" in the serif, "clubhouse" handwritten under it
  const words = site.brand.split(" ");
  const brandLead = words.slice(0, -1).join(" ");
  const brandTail = words[words.length - 1].toLowerCase();
  const index = stationIndex(pathname);
  const focused = index >= 0;
  const n = stations.length;
  const prev = stations[(index - 1 + n) % n];
  const next = stations[(index + 1) % n];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea")) return;
      if (pathname.startsWith("/simple")) return;
      if (e.key === "ArrowLeft") router.push(focused ? prev.href : stations[0].href);
      if (e.key === "ArrowRight") router.push(focused ? next.href : stations[0].href);
      if (e.key === "Escape" && focused) router.push("/");
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, focused, prev, next, pathname]);

  if (pathname.startsWith("/simple")) return null;

  return (
    <>
      <AnimatePresence mode="wait" initial={false}>
        {focused ? (
          // Zoomed in: the corner becomes an obvious way back out.
          <motion.div
            key="back"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            className="fixed left-4 top-4 z-30 md:left-6 md:top-6"
          >
            <Link
              href="/"
              className="group flex items-center gap-2 rounded-full bg-lily py-2.5 pl-3 pr-5 text-sm font-semibold text-navy shadow-[0_10px_30px_-10px_rgba(0,0,0,0.6)] transition hover:bg-white"
            >
              <span className="grid h-6 w-6 place-items-center rounded-full bg-navy text-lily transition group-hover:-translate-x-0.5">
                <Arrow dir="left" className="h-3.5 w-3.5" />
              </span>
              Back to the room
              <kbd className="ml-1 hidden rounded border border-navy/15 px-1.5 text-[10px] font-medium text-navy/50 md:inline">
                Esc
              </kbd>
            </Link>
          </motion.div>
        ) : (
          <motion.div
            key="intro"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="fixed left-4 right-4 top-4 z-30 md:left-6 md:right-auto md:top-6"
          >
            {/* Overview: a logotype in the corner, like a sign over the door, then
                who I am and the shortcuts a recruiter wants. */}
            <div className="[text-shadow:0_2px_14px_rgba(7,11,26,0.9)]">
              <Link href="/" className="block w-fit" aria-label={site.brand}>
                <span className="block font-serif text-[46px] leading-[0.9] tracking-tight">{brandLead}</span>
                <span className="relative ml-12 block w-fit font-hand text-[30px] leading-none text-gold">
                  {brandTail}
                  <svg
                    aria-hidden
                    viewBox="0 0 200 14"
                    preserveAspectRatio="none"
                    className="absolute -bottom-2 left-[-6%] h-2.5 w-[112%]"
                  >
                    <path
                      d="M2 9 C 40 4, 80 3, 120 6 S 180 10, 198 5"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                    />
                  </svg>
                </span>
              </Link>
              <p className="mt-4 text-[13px] text-lily/70">
                {site.name} · {site.studying} at Northeastern
              </p>
              <nav className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-medium md:hidden">
                <Link href="/projects" className="text-lily underline decoration-lily/30 underline-offset-4">
                  Projects
                </Link>
                <Link href="/resume" className="text-lily/80 underline decoration-lily/20 underline-offset-4">
                  Resume
                </Link>
                <Link href="/simple" className="text-lily/80 underline decoration-lily/20 underline-offset-4">
                  Simple view
                </Link>
              </nav>
              <Link
                href="/simple"
                className="mt-1.5 hidden text-[13px] text-lily/60 underline decoration-lily/20 underline-offset-4 transition hover:text-lily md:inline-block"
              >
                Prefer a plain page? Simple view
              </Link>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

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
              <Link href={prev.href} className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-lily/70 transition hover:bg-lily/10 hover:text-lily">
                <Arrow dir="left" /> {prev.section}
              </Link>
              <Link href="/" className="rounded-full bg-lily px-4 py-2 font-semibold text-navy">
                {stations[index].section}
              </Link>
              <Link href={next.href} className="inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-lily/70 transition hover:bg-lily/10 hover:text-lily">
                {next.section} <Arrow />
              </Link>
            </motion.nav>
          ) : (
            <motion.div
              key="all"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0, transition: { delay: 0.4 } }}
              exit={{ opacity: 0, y: 12 }}
              className="flex flex-col items-center gap-3 md:hidden"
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
      <AnimatePresence>{!focused && <Clipboard key="clipboard" />}</AnimatePresence>
    </>
  );
}
