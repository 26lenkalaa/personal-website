"use client";

import { useRoomReady } from "@/lib/roomReady";
import { usePath } from "@/lib/usePath";
import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef } from "react";
import { Clipboard } from "@/components/Clipboard";
import { site } from "@/content/site";
import { stationIndex, stations } from "@/content/stations";
import { Arrow } from "@/components/Arrow";
import { Gamepad } from "@/components/Gamepad";
import { KICK_BALL } from "@/lib/events";

/**
 * Name in the corner, and a bar at the bottom for moving around the room.
 * In the overview it lists every spot; zoomed in, it flips to the previous
 * or next spot, like moving between presents in a game lobby.
 */
export function HUD() {
  const pathname = usePath();
  const router = useRouter();
  const roomReady = useRoomReady();
  // "Abhi's Clubhouse" -> ABHI'S large and CLUBHOUSE small, in the league face
  const words = site.brand.split(" ");
  const brandLead = words.slice(0, -1).join(" ");
  const brandTail = words[words.length - 1].toLowerCase();
  const index = stationIndex(pathname);
  const focused = index >= 0;
  // One cycle through every spot, in the order stations.ts lists them.
  const n = stations.length;
  const prev = stations[(index - 1 + n) % n];
  const next = stations[(index + 1) % n];

  // When anything was last clicked: a click on an object or a link may have
  // started opening a page that's still loading.
  const lastClick = useRef(-Infinity);
  useEffect(() => {
    const onClick = () => {
      lastClick.current = performance.now();
    };
    window.addEventListener("click", onClick, true);
    return () => window.removeEventListener("click", onClick, true);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLElement && e.target.closest("input, textarea")) return;
      if (pathname.startsWith("/simple")) return;
      if (document.querySelector("dialog[open]")) return; // an enlarged view is open
      // From the room, right goes to the first spot and left to the last, as
      // a controller's bumpers do.
      if (e.key === "ArrowLeft") router.push(focused ? prev.href : stations[n - 1].href);
      if (e.key === "ArrowRight") router.push(focused ? next.href : stations[0].href);
      if (e.key === "Escape") {
        // Escape always means "back to the room". (A spot's card handles it
        // first, and from a sub-page goes back through its section.)
        if (pathname !== "/") router.push("/");
        // Already in the room, but an object clicked a moment ago may still be
        // loading its page (a first visit on a slow connection, or a page not
        // fetched ahead): a fresh trip to the room overrides that navigation,
        // so the spot doesn't open after Escape was pressed.
        else if (performance.now() - lastClick.current < 10_000) router.push("/");
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [router, focused, prev, next, pathname, n]);

  // The simple view and a blog post are pages of their own, with their own way
  // back. A controller still works there (its back button is their way back).
  if (pathname.startsWith("/simple") || /^\/blog\/[^/]+$/.test(pathname)) return <Gamepad />;

  return (
    <>
      <Gamepad />
      <AnimatePresence mode="wait" initial={false}>
        {focused ? (
          // Zoomed in: the corner becomes an obvious way back out.
          <m.div
            key="back"
            initial={{ opacity: 0, x: -12 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: -12 }}
            className="fixed left-4 top-4 z-30 md:left-6 md:top-6"
          >
            <Link
              href="/"
              aria-label="Back to the room"
              className="group flex items-center gap-2 rounded-[3px] bg-lily py-2 pl-2 pr-3.5 font-label text-[16px] font-semibold tracking-[0.03em] text-navy transition hover:bg-white md:py-2.5 md:pl-3 md:pr-5"
            >
              <span className="grid h-6 w-6 place-items-center rounded-[3px] bg-navy text-lily transition group-hover:-translate-x-0.5">
                <Arrow dir="left" className="h-3.5 w-3.5" />
              </span>
              {/* short on phones, where the full label covered the station signs */}
              <span className="md:hidden">Back</span>
              <span className="hidden md:inline">Back to the room</span>
              {/* Esc goes straight to the room only from a spot's own page; from
                  a sub-page (one project) it goes back to the spot first, and
                  that card's close button carries the hint instead. */}
              {pathname === stations[index].href && (
                <kbd className="ml-1 hidden rounded border border-navy/15 px-1.5 text-[10px] font-medium text-navy/50 md:inline">
                  Esc
                </kbd>
              )}
            </Link>
          </m.div>
        ) : (
          <m.div
            key="intro"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="fixed left-4 top-4 z-30 md:left-6 md:top-6"
          >
            {/* Overview: a logotype in the corner, like a sign over the door, then
                who I am and the shortcuts a recruiter wants. On a navy panel
                with a gold rule along its top, like the cover of a matchday
                programme: over the room the small lines sat on whatever the
                camera showed, and lost their contrast where the lit ceiling met
                the wall. */}
            <div className="w-fit rounded-[4px] border-t-[3px] border-gold bg-navy-deep/90 px-4 pb-3.5 pt-3 shadow-[0_18px_40px_-20px_rgba(4,8,24,0.85)] md:px-6 md:pb-4 md:pt-4">
              {/* The logotype, with the fast path for recruiters (everything on
                  one plain page) beside it: up here, the panel stays short
                  enough to leave the CONTACT sign and the tunnel in view. */}
              <div className="flex items-start justify-between gap-6">
                {/* a white focus ring here: gold would blend into the logo's gold */}
                <Link href="/" className="block w-fit [--focus-ring:var(--lily)]">
                  <span className="block font-label text-[30px] font-bold uppercase leading-[0.9] tracking-[0.06em] md:text-[46px]">{brandLead}</span>
                  <span className="mt-1.5 flex w-fit items-center gap-2.5 font-label text-[12px] md:mt-2 md:text-[15px] font-semibold uppercase leading-none tracking-[0.32em] text-gold">
                    <span aria-hidden className="h-[2px] w-5 bg-gold" />
                    {brandTail}
                    <span aria-hidden className="-ml-1.5 h-[2px] w-5 bg-gold" />
                  </span>
                </Link>
                <Link
                  href="/simple"
                  className="mt-1 hidden shrink-0 items-center gap-2 rounded-[3px] bg-lily px-4 py-2 text-sm font-semibold text-navy transition hover:bg-white md:inline-flex"
                >
                  Quick portfolio view <Arrow />
                </Link>
              </div>
              {/* On phones the intro is one compact strip, so the room fills the
                  screen; the contact links live in the Contact station there. */}
              <p className="mt-2.5 font-label text-[15px] font-semibold tracking-[0.02em] text-lily md:mt-3 md:text-[17px]">
                {site.name} · {site.studying}
              </p>
              <p className="mt-0.5 font-label text-[13px] font-medium tracking-[0.03em] text-mist md:text-[15px]">{site.standing}</p>
              {/* How to reach me, without opening anything first. */}
              <ul aria-label="Contact" className="mt-2 hidden flex-wrap items-center gap-x-4 gap-y-1 font-label text-[15px] font-medium tracking-[0.02em] md:flex">
                <li>
                  <a href={`mailto:${site.email}`} className="text-lily underline decoration-lily/40 underline-offset-4 transition hover:decoration-lily">
                    {site.email}
                  </a>
                </li>
                {site.links.map((l) => (
                  <li key={l.href}>
                    <a
                      href={l.href}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-lily underline decoration-lily/40 underline-offset-4 transition hover:decoration-lily"
                    >
                      {l.label} <Arrow dir="out" />
                    </a>
                  </li>
                ))}
              </ul>
              <nav className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 font-label text-[15px] font-medium tracking-[0.02em] md:hidden">
                {/* Projects and Resume are in the bottom bar already; only the way out of the room here */}
                <Link href="/simple" className="text-lily/80 underline decoration-lily/20 underline-offset-4">
                  Simple view
                </Link>
              </nav>
            </div>
          </m.div>
        )}
      </AnimatePresence>

      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-10 flex justify-center px-4">
        <AnimatePresence mode="wait">
          {focused ? (
            <m.nav
              key="flip"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              className="pointer-events-auto flex items-stretch rounded-[3px] border border-lily/10 bg-navy-deep font-label text-[16px] tracking-[0.04em]"
            >
              <Link href={prev.href} className="inline-flex items-center gap-1.5 px-4 py-2.5 text-lily/65 transition-colors hover:text-lily">
                <Arrow dir="left" /> {prev.section}
              </Link>
              {/* The current spot: plain text on its own page; from a sub-page
                  (one project) it leads back to that section's main view. */}
              {pathname === stations[index].href ? (
                <span aria-current="page" className="border-x border-lily/10 px-5 py-2.5 font-semibold text-lily shadow-[inset_0_-3px_0_var(--gold)]">
                  {stations[index].section}
                </span>
              ) : (
                <Link
                  href={stations[index].href}
                  className="inline-flex items-center gap-1.5 border-x border-lily/10 px-5 py-2.5 font-semibold text-lily shadow-[inset_0_-3px_0_var(--gold)] transition-colors hover:bg-lily/5"
                >
                  <Arrow dir="left" /> All {stations[index].section.toLowerCase()}
                </Link>
              )}
              <Link href={next.href} className="inline-flex items-center gap-1.5 px-4 py-2.5 text-lily/65 transition-colors hover:text-lily">
                {next.section} <Arrow />
              </Link>
            </m.nav>
          ) : (
            <m.div
              key="all"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0, transition: { delay: 0.4 } }}
              exit={{ opacity: 0, y: 12 }}
              // Phones, and windows too short for the team sheet (a phone on
              // its side), get the link bar instead.
              className="hidden flex-col items-center gap-3 max-md:flex [@media(max-height:639px)]:flex"
            >
              {/* Only over the room itself, once it's on screen: not on a "not found"
                  page (its card sits here) or where the room couldn't load. */}
              {pathname === "/" && roomReady && <p className="font-label text-[15px] font-semibold tracking-[0.04em] text-lily/85 [text-shadow:0_1px_8px_rgba(7,11,26,0.95)]">
                  <span className="pointer-coarse:hidden">Click</span>
                  <span className="hidden pointer-coarse:inline">Tap</span> anything in the room
                </p>}
              <nav className="pointer-events-auto flex flex-wrap justify-center rounded-[3px] border border-lily/10 bg-navy-deep font-label text-[15px] tracking-[0.03em]">
                {stations.map((s) => (
                  <Link
                    key={s.href}
                    href={s.href}
                    // Narrow enough for all five on one row on a 375px-wide phone.
                    className="px-2.5 py-2.5 text-lily/80 transition-colors hover:text-lily hover:shadow-[inset_0_-3px_0_var(--gold)]"
                  >
                    {s.section}
                  </Link>
                ))}
              </nav>
            </m.div>
          )}
        </AnimatePresence>
      </div>
      {/* The team sheet waits until the room is on screen. It's placed against
          this anchor, a point at the bottom-left corner (a transformed box is
          what fixed elements inside it are placed against): lifted a little so
          the whole board, tilted corner included, sits in the frame instead of
          running off the bottom edge, and drawn smaller on short windows so it
          stays clear of the intro panel. Too short even for that (a phone on
          its side), the link bar takes its place. */}
      <AnimatePresence>
        {!focused && roomReady && (
          <div
            key="clipboard"
            className="fixed bottom-0 left-0 z-10 h-0 w-0 origin-bottom-left -translate-y-8 [@media(max-height:780px)]:scale-90 [@media(max-height:700px)]:scale-75 [@media(max-height:639px)]:hidden"
          >
            <Clipboard />
          </div>
        )}
      </AnimatePresence>
      {/* The ball is kicked by clicking it; this is the keyboard's way, last in
          the room's tab order and only visible while it has focus. */}
      {!focused && roomReady && (
        <button
          type="button"
          onClick={() => window.dispatchEvent(new Event(KICK_BALL))}
          className="sr-only rounded-[3px] bg-lily text-sm font-semibold text-navy focus:not-sr-only focus:fixed focus:bottom-6 focus:left-1/2 focus:z-30 focus:-translate-x-1/2 focus:px-4 focus:py-2"
        >
          Kick the ball
        </button>
      )}
    </>
  );
}
