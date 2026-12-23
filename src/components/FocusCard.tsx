"use client";

import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Arrow } from "@/components/Arrow";
import { useNoWebGL } from "@/components/HUD";
import { useRoomReady } from "@/lib/roomReady";

type NavLink = { href: string; label: string };

// A phone held upright, where the card is a sheet along the bottom of the
// screen (the same test as the `upright:` variant in globals.css).
const UPRIGHT = "(max-width: 767px) and (orientation: portrait)";
function subscribeUpright(onChange: () => void) {
  const query = window.matchMedia(UPRIGHT);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}
const useUpright = () => useSyncExternalStore(subscribeUpright, () => window.matchMedia(UPRIGHT).matches, () => false);
const never = () => () => {};
/** False in the page's HTML and while it hydrates, true from then on. */
const useHydrated = () => useSyncExternalStore(never, () => true, () => false);
// how far a finger moves up or down the card's top to open or close it (px)
const SWIPE_PX = 24;

type Props = {
  eyebrow: string;
  title: string;
  children: ReactNode;
  /** Longer content, revealed when the card is expanded. */
  more?: ReactNode;
  moreLabel?: string;
  /** Where Esc and the close button go. */
  back?: NavLink;
  /**
   * Arrows for flipping between items inside one spot, e.g. trophies. Takes
   * over ←/→. The label is the arrow's whole accessible name, so say which
   * way it goes ("Previous project: WaterTracker").
   */
  prev?: NavLink;
  next?: NavLink;
};

/**
 * The small card that appears beside an object once the camera has zoomed in.
 * Opened in the room, it waits for the camera to arrive before showing up;
 * arriving on its page, it's there from the first paint.
 */
export function FocusCard({
  eyebrow,
  title,
  children,
  more,
  moreLabel = "Read more",
  back: backTo = { href: "/", label: "Back to the room" },
  prev,
  next,
}: Props) {
  const router = useRouter();
  // How the card comes in, decided once. Arriving on its page (its HTML,
  // then hydrating), it's simply there from the first paint, while the room
  // loads behind it: waiting for a camera move that isn't happening only
  // kept it hidden. Opened in the room, it slides in once the camera has
  // arrived (0.8 s), or at once while the room is still loading.
  const hydrated = useHydrated();
  const roomReady = useRoomReady();
  const [entrance] = useState<"none" | "now" | "camera">(() => (!hydrated ? "none" : roomReady ? "camera" : "now"));
  const delay = entrance === "camera" ? 0.8 : 0;
  // Without WebGL there's no room behind the card: it stands on a plain
  // background, in the middle, and says where everything is.
  const noWebGL = useNoWebGL();
  const back = noWebGL && backTo.href === "/" ? { href: "/", label: "Back to the start" } : backTo;
  const [expanded, setExpanded] = useState(false);
  // On a phone held upright the card is a sheet: it starts low, showing its
  // title and the start of what it says, so the object it's about stays in
  // view above it (on a 667px-tall phone only ~85px of room was left over a
  // long card), and opens up to nearly the full height on a tap.
  const sheet = useUpright();
  const [open, setOpen] = useState(false);
  // whether the closed sheet cuts anything off (then it offers to open)
  const [overflows, setOverflows] = useState(false);
  const body = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = body.current;
    const inner = content.current;
    if (!sheet || !el || !inner) return;
    const measure = () => {
      // (more than its bottom padding: that alone cut off is no loss)
      if (!open) setOverflows(el.scrollHeight - el.clientHeight > parseFloat(getComputedStyle(el).paddingBottom) + 2);
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    ro.observe(inner);
    return () => ro.disconnect();
  }, [sheet, open]);
  const openable = sheet && (overflows || open || !!more);
  const setSheet = (to: boolean) => {
    setOpen(to);
    if (!to) {
      setExpanded(false);
      body.current?.scrollTo({ top: 0 });
    }
  };
  // The card's main button: "Read more" opens the extra writing; on a phone
  // it opens the sheet too (and "Show all" opens a long card that has none).
  const toggle = () => {
    if (!sheet) return setExpanded((v) => !v);
    const opening = !(open || expanded);
    setSheet(opening);
    setExpanded(opening && !!more);
  };
  const label = expanded || (sheet && open) ? "Show less" : more ? moreLabel : "Show all";
  // A swipe up or down the sheet's top opens or closes it, and a tap on its
  // title does either. (A swipe also ends in a click: that one is ignored.)
  const swipe = useRef<number | null>(null);
  const swiped = useRef(false);
  // Set once Escape has sent this card back: it stays on screen until the
  // next page is ready, so a second press in that moment must go on up.
  const leaving = useRef(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // An open enlarged view handles its own keys (Escape closes it).
      if (document.querySelector("dialog[open]")) return;
      // Alt/Cmd + an arrow is the browser's Back or Forward: leave it to the
      // browser, or the card and the history would go different ways.
      if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
      if (e.key === "Escape") {
        // Straight back, even with the card expanded: collapsing it first
        // took a second press, and a press that leaves the camera where it
        // is reads as Escape not working. Pressed again before that page has
        // come up, it carries on to the room (repeated presses re-sent this
        // card's own way back, and were lost).
        e.stopImmediatePropagation();
        router.push(leaving.current ? "/" : back.href);
        leaving.current = true;
      } else if (e.key === "ArrowLeft" && prev) {
        e.stopImmediatePropagation();
        router.push(prev.href);
      } else if (e.key === "ArrowRight" && next) {
        e.stopImmediatePropagation();
        router.push(next.href);
      }
    };
    // Capture phase, so these win over the room-level arrow keys.
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [router, back.href, prev, next]);

  return (
    <>
      {/* Beside the object on landscape screens; at the bottom, under it, on
          phones and on portrait tablets, where beside it left the object a
          sliver of the width (CameraRig frames each case to match). Beside it,
          no taller than leaves the bottom bar clear on short windows (a phone
          on its side), where it used to cover the bar's next link. */}
      {/* Without WebGL the still of the room (StillRoom) stands behind the card,
          so the card keeps its usual place beside or under its object. */}
      {/* A phone held upright: just above the dock (48px, over the home
          indicator). On its side: the full height on the right, under the
          sound switch, with the dock in the bottom-left corner. */}
      <div className="focus-card-place">
        <m.section
          // CameraRig measures this to frame the object above the card on phones
          // and portrait tablets (as it sits closed: opened, it covers the room anyway).
          data-focus-card=""
          data-sheet-open={sheet && open ? "" : undefined}
          // shown as is without JavaScript (see the layout's noscript style)
          data-enter=""
          data-expanded={expanded ? "" : undefined}
          // (a phone's sheet only grows taller, eased by its max-height below:
          // the layout animation stretched its text as it went)
          layout={!sheet}
          // Slides in with a slight tilt that straightens as it lands, with a
          // little spring at the end; a phone's sheet rises from the dock.
          // (Arriving on the page, it starts where it lands: see `entrance`.)
          initial={entrance === "none" ? false : sheet ? { opacity: 0, y: 28 } : { opacity: 0, x: 28, y: 6, rotate: 1.6 }}
          animate={{ opacity: 1, x: 0, y: 0, rotate: 0 }}
          transition={{
            opacity: { duration: 0.35, delay },
            default: { type: "spring", stiffness: 210, damping: 20, delay },
            layout: { type: "spring", stiffness: 260, damping: 28 },
          }}
          // (its place and size on each kind of screen: .focus-card in globals.css)
          className="focus-card group/card"
        >
          {/* faint paper grain, so the card reads like printed stock rather than a flat panel */}
          <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.05] mix-blend-multiply">
            <filter id="card-grain">
              <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
            </filter>
            <rect width="100%" height="100%" filter="url(#card-grain)" />
          </svg>
          {/* Closed, the sheet doesn't scroll: what it cuts off fades out and
              its button opens it. Open, it scrolls on its own, without
              dragging the page along at either end. */}
          <div
            ref={body}
            className={`relative p-6 md:p-7 upright:px-5 upright:pb-5 ${
              sheet && !open ? "overflow-hidden" : "overflow-y-auto overscroll-contain"
            } ${openable ? "upright:pt-3" : ""}`}
          >
            <div ref={content}>
              {/* The sheet's top: a grip to say it opens, and the eyebrow and
                  title to tap or swipe. (The button below does the same for
                  the keyboard and screen readers.) */}
              <div
                className={openable ? "touch-none" : undefined}
                onPointerDown={(e) => {
                  swiped.current = false;
                  swipe.current = openable && e.pointerType !== "mouse" ? e.clientY : null;
                }}
                onPointerUp={(e) => {
                  const from = swipe.current;
                  swipe.current = null;
                  if (from === null || Math.abs(e.clientY - from) < SWIPE_PX) return;
                  swiped.current = true;
                  setSheet(e.clientY < from);
                }}
                onPointerCancel={() => (swipe.current = null)}
                onClick={(e) => {
                  if (swiped.current) return void (swiped.current = false);
                  if (!openable || (e.target as HTMLElement).closest("a, button")) return;
                  if (overflows || open) setSheet(!open);
                  else toggle();
                }}
              >
                {openable && <div aria-hidden className="mx-auto mb-3 h-1 w-10 rounded-full bg-navy/20" />}
                {noWebGL && (
                  <p className="mb-4 rounded-[3px] bg-navy/[0.06] px-3 py-2 text-[15px] font-medium leading-snug text-navy">
                    This browser can&apos;t show the live 3D room, so this is a picture of it.{" "}
                    <Link href="/simple" className="inline-block font-semibold underline decoration-navy/40 underline-offset-4 hover:decoration-navy">
                      Everything is in the simple view
                    </Link>
                    .
                  </p>
                )}
                <div className="flex items-start justify-between gap-4">
                  <p className="font-label text-[14px] font-semibold uppercase tracking-[0.12em] text-[#765a22]">{eyebrow}</p>
                  <Link
                    href={back.href}
                    aria-label={back.label}
                    title={`${back.label} (Esc)`}
                    className="-mr-2 -mt-2 grid h-8 w-8 shrink-0 place-items-center rounded-[3px] text-navy/70 transition hover:bg-navy/5 hover:text-navy active:bg-navy/10 pointer-coarse:-mr-3 pointer-coarse:-mt-3 pointer-coarse:h-11 pointer-coarse:w-11"
                  >
                    <Arrow dir="close" className="h-3.5 w-3.5" />
                  </Link>
                </div>
                <h1 className="mt-1 font-display text-[34px] font-bold leading-[1.05]">
                  {title}
                </h1>
              </div>
              <div className="mt-3 text-[16px] font-medium leading-relaxed text-navy/90">{children}</div>

              <AnimatePresence initial={false}>
                {expanded && more && (
                  <m.div
                    key="more"
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: "auto" }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.3 }}
                    className="overflow-hidden"
                  >
                    <div className="mt-6 border-t border-navy/10 pt-6 text-[16px] font-medium leading-relaxed text-navy/90">
                      {more}
                    </div>
                  </m.div>
                )}
              </AnimatePresence>
            </div>
            {/* What the closed sheet cuts off fades into the paper. (Held to
                the bottom edge itself: a sticky box keeps clear of the
                scroller's padding, so it's offset by that, 20px.) */}
            {sheet && !open && overflows && (
              <div aria-hidden className="pointer-events-none sticky -bottom-5 -mx-5 -mt-16 h-16 bg-gradient-to-t from-paper from-25% to-paper/0" />
            )}
          </div>

          {(more || prev || next || openable) && (
            <div className="relative flex items-center justify-between gap-3 border-t border-navy/10 px-6 py-4 md:px-7 upright:px-5 upright:py-3">
              {more || openable ? (
                <button
                  onClick={toggle}
                  aria-expanded={sheet ? open || expanded : expanded}
                  className="rounded-[3px] bg-navy px-4 py-2 font-label text-[15px] font-semibold tracking-[0.04em] text-lily transition-colors hover:bg-navy-deep active:bg-navy-deep pointer-coarse:min-h-11"
                >
                  {label}
                </button>
              ) : (
                <span />
              )}
              {(prev || next) && (
                <div className="flex gap-1">
                  {[prev, next].map((link, i) =>
                    link ? (
                      <Link
                        key={link.href}
                        href={link.href}
                        aria-label={link.label}
                        title={link.label}
                        className="grid h-9 w-9 place-items-center rounded-[3px] border border-navy/15 text-navy transition hover:bg-navy hover:text-lily active:bg-navy active:text-lily pointer-coarse:h-11 pointer-coarse:w-11"
                      >
                        <Arrow dir={i === 0 ? "left" : "right"} />
                      </Link>
                    ) : (
                      <span key={i} className="h-9 w-9 pointer-coarse:h-11 pointer-coarse:w-11" />
                    ),
                  )}
                </div>
              )}
            </div>
          )}
        </m.section>
      </div>
    </>
  );
}
