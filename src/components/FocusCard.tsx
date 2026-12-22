"use client";

import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Arrow } from "@/components/Arrow";
import { useNoWebGL } from "@/components/HUD";

type NavLink = { href: string; label: string };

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
 * It waits for the camera to arrive before showing up.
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
  // Without WebGL there's no room behind the card: it stands on a plain
  // background, in the middle, and says where everything is.
  const noWebGL = useNoWebGL();
  const back = noWebGL && backTo.href === "/" ? { href: "/", label: "Back to the start" } : backTo;
  const [expanded, setExpanded] = useState(false);
  // Set once Escape has sent this card back: it stays on screen until the
  // next page is ready, so a second press in that moment must go on up.
  const leaving = useRef(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // An open enlarged view handles its own keys (Escape closes it).
      if (document.querySelector("dialog[open]")) return;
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
      {/* Without WebGL: a plain backdrop over the room's fallback message
          (the card says the same), under the bottom bar. */}
      {noWebGL && <div aria-hidden className="fixed inset-0 z-[5] bg-night" />}
      {/* Beside the object on landscape screens; at the bottom, under it, on
          phones and on portrait tablets, where beside it left the object a
          sliver of the width (CameraRig frames each case to match). Beside it,
          no taller than leaves the bottom bar clear on short windows (a phone
          on its side), where it used to cover the bar's next link. */}
      <div
        className={`pointer-events-none fixed inset-x-3 bottom-24 z-20 flex justify-center md:portrait:inset-x-6 md:landscape:bottom-auto md:landscape:top-0 md:landscape:h-full md:landscape:items-center ${
          noWebGL ? "" : "md:landscape:inset-x-auto md:landscape:right-8"
        }`}
      >
        <m.section
          // CameraRig measures this to frame the object above the card on phones and portrait tablets.
          data-focus-card=""
          // shown as is without JavaScript (see the layout's noscript style)
          data-enter=""
          data-expanded={expanded ? "" : undefined}
          layout
          // Slides in with a slight tilt that straightens as it lands, with a
          // little spring at the end.
          initial={{ opacity: 0, x: 28, y: 6, rotate: 1.6 }}
          animate={{ opacity: 1, x: 0, y: 0, rotate: 0 }}
          transition={{
            opacity: { duration: 0.35, delay: 0.8 },
            default: { type: "spring", stiffness: 210, damping: 20, delay: 0.8 },
            layout: { type: "spring", stiffness: 260, damping: 28 },
          }}
          className={`group/card pointer-events-auto relative flex max-h-[min(62vh,calc(100vh-11rem))] w-full [--focus-ring:var(--navy)] flex-col overflow-hidden rounded-[4px] border-t-[3px] border-navy bg-paper text-navy shadow-[0_18px_40px_-20px_rgba(4,8,24,0.75)] md:portrait:max-h-[46vh] md:portrait:max-w-[600px] md:landscape:max-h-[min(82vh,calc(100vh-12.5rem))] ${
            expanded ? "md:landscape:w-[540px]" : "md:landscape:w-[380px]"
          }`}
        >
          {/* faint paper grain, so the card reads like printed stock rather than a flat panel */}
          <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.05] mix-blend-multiply">
            <filter id="card-grain">
              <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
            </filter>
            <rect width="100%" height="100%" filter="url(#card-grain)" />
          </svg>
          <div className="relative overflow-y-auto p-6 md:p-7">
            {noWebGL && (
              <p className="mb-4 rounded-[3px] bg-navy/[0.06] px-3 py-2 text-[15px] font-medium leading-snug text-navy">
                This browser can&apos;t show the 3D room.{" "}
                <Link href="/simple" className="font-semibold underline decoration-navy/40 underline-offset-4 hover:decoration-navy">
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
                className="-mr-2 -mt-2 grid h-8 w-8 shrink-0 place-items-center rounded-[3px] text-navy/70 transition hover:bg-navy/5 hover:text-navy"
              >
                <Arrow dir="close" className="h-3.5 w-3.5" />
              </Link>
            </div>
            <h1 className="mt-1 font-display text-[34px] font-bold leading-[1.05]">
              {title}
            </h1>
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

          {(more || prev || next) && (
            <div className="relative flex items-center justify-between gap-3 border-t border-navy/10 px-6 py-4 md:px-7">
              {more ? (
                <button
                  onClick={() => setExpanded((v) => !v)}
                  className="rounded-[3px] bg-navy px-4 py-2 font-label text-[15px] font-semibold tracking-[0.04em] text-lily transition-colors hover:bg-navy-deep"
                >
                  {expanded ? "Show less" : moreLabel}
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
                        className="grid h-9 w-9 place-items-center rounded-[3px] border border-navy/15 text-navy transition hover:bg-navy hover:text-lily"
                      >
                        <Arrow dir={i === 0 ? "left" : "right"} />
                      </Link>
                    ) : (
                      <span key={i} className="h-9 w-9" />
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
