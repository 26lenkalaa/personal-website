"use client";

import { AnimatePresence, m } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { Arrow } from "@/components/Arrow";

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
  /** Arrows for flipping between items inside one spot, e.g. trophies. Takes over ←/→. */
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
  back = { href: "/", label: "Back to the room" },
  prev,
  next,
}: Props) {
  const router = useRouter();
  const [expanded, setExpanded] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // An open enlarged view handles its own keys (Escape closes it).
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        if (expanded) setExpanded(false);
        else router.push(back.href);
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
  }, [router, back.href, prev, next, expanded]);

  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-24 z-20 flex justify-center md:inset-x-auto md:bottom-auto md:right-8 md:top-0 md:h-full md:items-center">
      <m.section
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
        className={`pointer-events-auto relative flex max-h-[70vh] w-full [--focus-ring:var(--navy)] flex-col overflow-hidden rounded-[4px] border-t-[3px] border-navy bg-paper text-navy shadow-[0_18px_40px_-20px_rgba(4,8,24,0.75)] md:max-h-[82vh] ${
          expanded ? "md:w-[540px]" : "md:w-[380px]"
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
          <div className="flex items-start justify-between gap-4">
            <p className="font-label text-[14px] font-semibold uppercase tracking-[0.12em] text-[#765a22]">{eyebrow}</p>
            <Link
              href={back.href}
              aria-label={back.label}
              title={`${back.label} (Esc)`}
              className="-mr-2 -mt-2 grid h-8 w-8 shrink-0 place-items-center rounded-[3px] text-navy/50 transition hover:bg-navy/5 hover:text-navy"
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
  );
}
