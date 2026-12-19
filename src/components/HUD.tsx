"use client";

import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { site } from "@/content/site";
import { stations } from "@/content/stations";

/** Club badge in the corner, plus a menu of the room's objects on the home view. */
export function HUD() {
  const pathname = usePathname();
  const home = pathname === "/";

  return (
    <>
      <Link
        href="/"
        className={`fixed left-5 top-5 z-30 items-center gap-3 rounded-full py-1 pl-1 pr-4 transition hover:bg-chalk/10 ${
          home ? "flex" : "hidden md:flex"
        }`}
      >
        <span className="grid h-11 w-11 place-items-center rounded-full border-2 border-chalk font-display text-lg">
          {site.initials}
        </span>
        <span className="leading-tight">
          <span className="block font-display text-lg uppercase tracking-wide">{site.name}</span>
          <span className="block font-mono text-[10px] uppercase tracking-[0.25em] text-chalk/60">
            The Clubhouse
          </span>
        </span>
      </Link>

      <AnimatePresence>
        {home && (
          <motion.div
            key="menu"
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0, transition: { delay: 0.6 } }}
            exit={{ opacity: 0, y: 24 }}
            className="pointer-events-none fixed inset-x-0 bottom-6 z-10 flex flex-col items-center gap-3 px-4"
          >
            <p className="font-mono text-[11px] uppercase tracking-[0.25em] text-chalk/70">
              Click anything in the room, or pick a spot
            </p>
            <nav className="pointer-events-auto flex flex-wrap justify-center gap-2 rounded-full bg-night/70 p-1.5 backdrop-blur">
              {stations.map((s) => (
                <Link
                  key={s.href}
                  href={s.href}
                  className="group rounded-full px-4 py-2 transition hover:bg-chalk hover:text-ink"
                >
                  <span className="font-display uppercase tracking-wide">{s.section}</span>
                  <span className="ml-2 hidden font-mono text-[10px] uppercase tracking-[0.2em] text-chalk/50 group-hover:text-kit sm:inline">
                    {s.object}
                  </span>
                </Link>
              ))}
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
