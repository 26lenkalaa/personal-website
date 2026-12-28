"use client";

import { force3DRoom, getWebGLSupport } from "@/lib/renderTier";
import { useRoomReady } from "@/lib/roomReady";
import { usePath } from "@/lib/usePath";
import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { Clipboard } from "@/components/Clipboard";
import { site } from "@/content/site";
import { stationIndex, stations } from "@/content/stations";
import { Arrow } from "@/components/Arrow";
import { Gamepad } from "@/components/Gamepad";
import { KICK_BALL } from "@/lib/events";

const never = () => () => {};

/** False while the page hydrates (and on the server), true from then on. */
function useHydrated() {
  return useSyncExternalStore(never, () => true, () => false);
}

/**
 * True if this browser can't draw WebGL at all, so the live room never comes
 * (a still of it shows instead, see StillRoom). Uses the one shared probe in
 * renderTier, checked once, after hydration.
 */
export function useNoWebGL() {
  return useSyncExternalStore(never, () => getWebGLSupport() === "none", () => false);
}

/**
 * True on a GPU-less browser that shows the pre-rendered still of the room
 * (it hasn't asked for the live one), where "drag to look around" isn't so.
 * Checked after hydration, like useNoWebGL.
 */
function useStillRoom() {
  return useSyncExternalStore(never, () => getWebGLSupport() === "software" && !force3DRoom(), () => false);
}

/**
 * Where the visitor is, as the HUD sees it. `paths` lists every real page
 * (from the layout), so an address that isn't one is a "not found" page.
 *
 * GitHub Pages answers every unknown address with the one 404.html, rendered
 * at build time for a made-up path. So on a not-found page the HUD draws
 * nothing that depends on the address until the page has hydrated (the
 * server's version and the browser's first one then agree), and only then
 * the HUD for the section the address is under. Drawn straight away, it
 * differed from the server's HTML (React error #418).
 */
function useRoute(paths: string[]) {
  // ("/about/index.html" is /about/ too: usePath reads it as /about)
  const path = usePath();
  const hydrated = useHydrated();
  const known = paths.includes(path);
  const index = stationIndex(path);
  return {
    path,
    /** false only while a not-found page hydrates: draw nothing address-specific yet */
    settled: known || hydrated,
    index,
    focused: index >= 0,
    /** the simple view and a blog post are pages of their own, with their own way back */
    ownPage: known && (path === "/simple" || /^\/blog\/[^/]+$/.test(path)),
    /** not a page of the site: a card says so, over the overview's still */
    notFound: !known,
  };
}

type Props = {
  /** Every real page's path, without the trailing slash ("/", "/about", "/blog/thinking-reed"). */
  paths: string[];
};

/**
 * The corner of the screen: my name and the shortcuts in the overview; zoomed
 * in, the way back out. The keys and the controller are handled here too.
 * The bottom bar and the team sheet are HUDDock, drawn after the page so the
 * keyboard reaches a card before the bar under it.
 */
export function HUD({ paths }: Props) {
  const { path: pathname, settled, index, focused, ownPage } = useRoute(paths);
  const router = useRouter();
  const noWebGL = useNoWebGL();
  // "Abhi's Clubhouse" -> ABHI'S large and CLUBHOUSE small, in the league face
  const words = site.brand.split(" ");
  const brandLead = words.slice(0, -1).join(" ");
  const brandTail = words[words.length - 1].toLowerCase();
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
      if (pathname === "/simple") return;
      if (document.querySelector("dialog[open]")) return; // an enlarged view is open
      // Alt+arrow (Cmd+arrow on a Mac) is the browser's own back and forward,
      // and Ctrl or Shift with an arrow is the system's: answering those too
      // sent the room to a second spot while the browser went somewhere else.
      if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
      // From the room, right goes to the first spot and left to the last, as
      // a controller's bumpers do.
      if (e.key === "ArrowLeft") router.push(focused ? prev.href : stations[n - 1].href);
      if (e.key === "ArrowRight") router.push(focused ? next.href : stations[0].href);
      if (e.key === "Escape") {
        // A blog post goes back to the board (or to the simple view it came
        // from), as the post itself does. The post's own handler takes it once
        // the post has hydrated; a long page hydrates after this one, and an
        // Escape pressed in between went to the room instead.
        if (/^\/blog\/[^/]+$/.test(pathname)) {
          router.push(new URLSearchParams(window.location.search).get("from") === "simple" ? "/simple#writing" : "/blog");
          return;
        }
        // Escape otherwise means "back to the room". (A spot's card handles it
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

  // The simple view and a blog post have their own way back. A controller
  // still works there (its back button is their way back).
  if (ownPage || !settled) return <Gamepad />;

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
            // phones: in from the screen's corner, clear of a notch or rounded corner
            className="fixed left-4 top-4 z-30 md:left-6 md:top-6 phone:left-[var(--safe-l)] phone:top-[var(--safe-t)]"
          >
            <Link
              href="/"
              aria-label={noWebGL ? "Back to the start" : "Back to the room"}
              // the Esc key's hint below is for sighted keyboard users; this says it to assistive tech
              aria-keyshortcuts={pathname === stations[index].href ? "Escape" : undefined}
              className="group flex items-center gap-2 rounded-[3px] bg-lily py-2 pl-2 pr-3.5 font-label text-[16px] font-semibold tracking-[0.03em] text-navy transition hover:bg-white active:bg-mist md:py-2.5 md:pl-3 md:pr-5 phone:min-h-11 phone:py-0 phone:pl-2.5 phone:pr-4 pointer-coarse:min-h-11"
            >
              <span className="grid h-6 w-6 place-items-center rounded-[3px] bg-navy text-lily transition group-hover:-translate-x-0.5">
                <Arrow dir="left" className="h-3.5 w-3.5" />
              </span>
              {/* short on phones, where the full label covered the station signs */}
              <span className="md:hidden sideways:inline">Back</span>
              {/* without WebGL there's no room to go back to, only the list of sections */}
              <span className="hidden md:inline sideways:hidden">{noWebGL ? "Back to the start" : "Back to the room"}</span>
              {/* Esc goes straight to the room only from a spot's own page; from
                  a sub-page (one project) it goes back to the spot first, and
                  that card's close button carries the hint instead. */}
              {pathname === stations[index].href && (
                <kbd aria-hidden="true" className="ml-1 hidden rounded border border-navy/25 px-1.5 text-[11px] font-semibold text-navy/75 md:inline sideways:hidden">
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
            className="fixed left-4 top-4 z-30 md:left-6 md:top-6 phone:left-[var(--safe-l)] phone:top-[var(--safe-t)]"
          >
            {/* Overview: a logotype in the corner, like a sign over the door, then
                who I am and the shortcuts a recruiter wants. On a navy panel
                with a gold rule along its top, like the cover of a matchday
                programme: over the room the small lines sat on whatever the
                camera showed, and lost their contrast where the lit ceiling met
                the wall. */}
            {/* data-intro: CameraRig frames a phone's room under this panel's bottom edge */}
            <div data-intro="" className="w-fit rounded-[4px] border-t-[3px] border-gold bg-navy-deep/90 px-4 pb-3.5 pt-3 shadow-[0_18px_40px_-20px_rgba(4,8,24,0.85)] md:px-6 md:pb-4 md:pt-4 phone:pb-3 phone:pr-3 phone:pt-2.5 sideways:flex sideways:items-center sideways:gap-5 sideways:px-4">
              {/* The logotype, with the fast path for recruiters (everything on
                  one plain page) beside it: up here, the panel stays short
                  enough to leave the CONTACT sign and the tunnel in view. */}
              <div className="flex items-start justify-between gap-6 phone:items-center phone:gap-5 sideways:contents">
                {/* a white focus ring here: gold would blend into the logo's gold */}
                <Link href="/" className="block w-fit [--focus-ring:var(--lily)]">
                  <span className="block font-label text-[30px] font-bold uppercase leading-[0.9] tracking-[0.06em] md:text-[46px] sideways:text-[28px]">{brandLead}</span>
                  <span className="mt-1.5 flex w-fit items-center gap-2.5 font-label text-[12px] md:mt-2 md:text-[15px] font-semibold uppercase leading-none tracking-[0.32em] text-gold sideways:mt-1.5 sideways:text-[12px]">
                    <span aria-hidden className="h-[2px] w-5 bg-gold" />
                    {brandTail}
                    <span aria-hidden className="-ml-1.5 h-[2px] w-5 bg-gold" />
                  </span>
                </Link>
                <Link
                  href="/simple"
                  className="mt-1 hidden shrink-0 items-center gap-2 rounded-[3px] bg-lily px-4 py-2 text-sm font-semibold text-navy transition hover:bg-white md:inline-flex sideways:hidden"
                >
                  Quick portfolio view <Arrow />
                </Link>
                {/* Phones: the way out of the room (everything on one plain
                    page) beside the logotype, as a button a thumb can hit.
                    Projects and Resume are in the dock along the bottom. */}
                <Link
                  href="/simple"
                  className="inline-flex min-h-11 shrink-0 items-center gap-1.5 rounded-[3px] border border-lily/30 px-3 font-label text-[15px] font-semibold tracking-[0.03em] text-lily transition-colors active:bg-lily/10 md:hidden sideways:order-last sideways:inline-flex"
                >
                  {/* the quick portfolio view, short for a phone's width */}
                  Quick view <Arrow className="h-3.5 w-3.5" />
                </Link>
              </div>
              {/* On phones the intro is one compact strip, so the room fills the
                  screen; the contact links live in the Contact station there. */}
              <div>
                <p className="mt-2.5 font-label text-[15px] font-semibold tracking-[0.02em] text-lily md:mt-3 md:text-[17px] phone:mt-2 sideways:mt-0 sideways:text-[15px]">
                  {site.name} · {site.studying}
                </p>
                <p className="mt-0.5 font-label text-[13px] font-medium tracking-[0.03em] text-mist md:text-[15px] sideways:text-[13px]">{site.standing}</p>
              </div>
              {/* How to reach me, without opening anything first. */}
              <ul aria-label="Contact" className="mt-2 hidden flex-wrap items-center gap-x-4 gap-y-1 font-label text-[15px] font-medium tracking-[0.02em] md:flex sideways:hidden">
                {site.emails.map((e) => (
                  <li key={e.address}>
                    <a href={`mailto:${e.address}`} className="text-lily underline decoration-lily/40 underline-offset-4 transition hover:decoration-lily">
                      {e.address}
                    </a>
                  </li>
                ))}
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
            </div>
          </m.div>
        )}
      </AnimatePresence>
    </>
  );
}

// Every link in the bottom bar: pressed in on touch, a thumb's height on phones.
const dockLink =
  "inline-flex items-center justify-center transition-colors hover:text-lily active:bg-lily/10 phone:min-h-11 phone:min-w-11 phone:py-0 upright:min-h-12";

/**
 * The bottom of the screen: a bar for moving around the room and, in the
 * overview, the team sheet. In the overview it lists every spot; zoomed in, it
 * flips to the previous or next spot, like moving between presents in a game
 * lobby. Drawn after the page, so Tab goes corner, card, then this bar.
 */
export function HUDDock({ paths }: Props) {
  const { path: pathname, settled, index, focused, ownPage, notFound } = useRoute(paths);
  const roomReady = useRoomReady();
  const noWebGL = useNoWebGL();
  const stillRoom = useStillRoom();
  const n = stations.length;
  const prev = stations[(index - 1 + n) % n];
  const next = stations[(index + 1) % n];
  if (ownPage || !settled) return null;

  return (
    <>
      {/* Phones: a dock along the bottom, the width of the screen when upright,
          above the home indicator, every link a full thumb's height (48px).
          On its side, the station bar moves to the bottom-left corner, under
          the room, so the card can stand the full height on the right. */}
      <div className="pointer-events-none fixed inset-x-0 bottom-6 z-10 flex justify-center px-4 phone:bottom-[var(--safe-b)] upright:px-3 sideways:pl-[var(--safe-l)] sideways:pr-[var(--safe-r)]">
        {/* initial={false}: drawn at once on the first page, so it's there
            without JavaScript too (it used to wait at opacity 0 for a slide-in) */}
        <AnimatePresence mode="wait" initial={false}>
          {focused ? (
            <m.nav
              key="flip"
              aria-label="Sections"
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: 12 }}
              className="pointer-events-auto flex items-stretch rounded-[3px] border border-lily/10 bg-navy-deep font-label text-[16px] tracking-[0.04em] upright:w-full upright:text-[15px] sideways:mr-auto"
            >
              <Link href={prev.href} className={`${dockLink} gap-1.5 px-4 py-2.5 text-lily/65 upright:flex-1`}>
                <Arrow dir="left" /> {prev.section}
              </Link>
              {/* The current spot: plain text on its own page; from a sub-page
                  (one project) it leads back to that section's main view. */}
              {pathname === stations[index].href ? (
                <span aria-current="page" className="inline-flex items-center justify-center border-x border-lily/10 px-5 py-2.5 font-semibold text-lily shadow-[inset_0_-3px_0_var(--gold)] phone:min-h-11 upright:min-h-12 upright:flex-[1.3_1_0%] upright:px-2">
                  {stations[index].section}
                </span>
              ) : (
                <Link
                  href={stations[index].href}
                  className={`${dockLink} gap-1.5 border-x border-lily/10 px-5 py-2.5 font-semibold text-lily shadow-[inset_0_-3px_0_var(--gold)] hover:bg-lily/5 upright:flex-[1.3_1_0%] upright:px-2`}
                >
                  <Arrow dir="left" /> All {stations[index].section.toLowerCase()}
                </Link>
              )}
              <Link href={next.href} className={`${dockLink} gap-1.5 px-4 py-2.5 text-lily/65 upright:flex-1`}>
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
              // its side), get the link bar instead. So does a browser without
              // WebGL, where the team sheet (which waits for the room) never comes.
              // Under a not-found page's card (on a phone's side, the full
              // height on the right), the bar keeps to the bottom-left corner,
              // as it does on a spot's page: centred, the card hid its last links.
              className={`flex-col items-center gap-3 upright:w-full upright:gap-2.5 ${noWebGL ? "flex" : "hidden max-md:flex [@media(max-height:639px)]:flex"} ${notFound ? "sideways:mr-auto" : ""}`}
            >
              {/* Only over the room itself: not on a "not found" page (its card
                  sits here), nor over the still of a room that can't be drawn.
                  It's in the page's HTML from the first paint, dimmed until the
                  room is on screen. (Added only once the room was up, it was the
                  page's largest late paint: phones' Largest Contentful Paint
                  waited for the whole 3D room, 17 s in Lighthouse.) */}
              {pathname === "/" && !noWebGL && !stillRoom && <p className={`font-label text-[15px] font-semibold tracking-[0.04em] transition-colors duration-700 [text-shadow:0_1px_8px_rgba(7,11,26,0.95)] ${roomReady ? "text-lily/85" : "text-lily/50"}`}>
                  <span className="pointer-coarse:hidden">Click anything in the room</span>
                  <span className="hidden pointer-coarse:inline pointer-coarse:portrait:hidden">Tap anything in the room</span>
                  {/* upright, the room is wider than the screen: a drag looks along it (CameraRig) */}
                  <span className="hidden pointer-coarse:portrait:inline">Tap anything · Drag to look around</span>
                </p>}
              {/* data-dock: CameraRig frames a phone's room to end above this, and the hint over it */}
              <nav data-dock="" aria-label="Sections" className="pointer-events-auto flex flex-wrap justify-center rounded-[3px] border border-lily/10 bg-navy-deep font-label text-[15px] tracking-[0.03em] upright:w-full upright:flex-nowrap">
                {stations.map((s) => (
                  <Link
                    key={s.href}
                    href={s.href}
                    // Narrow enough for all five on one row on a 375px-wide phone.
                    className={`${dockLink} px-2.5 py-2.5 text-lily/80 hover:shadow-[inset_0_-3px_0_var(--gold)] upright:flex-1 upright:px-1`}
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
          running off the bottom edge, and drawn a little smaller on short
          windows, where the room's objects come further down the screen. Too
          short even for that (a phone on its side), the link bar takes its place. */}
      <AnimatePresence>
        {!focused && roomReady && (
          <div
            key="clipboard"
            className="fixed bottom-0 left-0 z-10 h-0 w-0 origin-bottom-left -translate-y-6 [@media(max-height:780px)]:scale-90 [@media(max-height:639px)]:hidden"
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
