"use client";

import { AnimatePresence, motion } from "motion/react";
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
      <motion.section
        layout
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1], delay: 0.9, layout: { duration: 0.35 } }}
        className={`pointer-events-auto flex max-h-[70vh] w-full flex-col overflow-hidden rounded-3xl bg-lily text-navy shadow-[0_30px_80px_-20px_rgba(0,0,0,0.6)] md:max-h-[82vh] ${
          expanded ? "md:w-[540px]" : "md:w-[380px]"
        }`}
      >
        <div className="overflow-y-auto p-6 md:p-7">
          <div className="flex items-start justify-between gap-4">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-navy/50">{eyebrow}</p>
            <Link
              href={back.href}
              aria-label={back.label}
              title={`${back.label} (Esc)`}
              className="-mr-2 -mt-2 grid h-8 w-8 shrink-0 place-items-center rounded-full text-navy/50 transition hover:bg-navy/5 hover:text-navy"
            >
              ✕
            </Link>
          </div>
          <h1 className="mt-2 font-display text-[28px] font-extrabold leading-tight tracking-tight">
            {title}
          </h1>
          <div className="mt-3 text-[15px] leading-relaxed text-navy/75">{children}</div>

          <AnimatePresence initial={false}>
            {expanded && more && (
              <motion.div
                key="more"
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                exit={{ opacity: 0, height: 0 }}
                transition={{ duration: 0.3 }}
                className="overflow-hidden"
              >
                <div className="mt-6 border-t border-navy/10 pt-6 text-[15px] leading-relaxed text-navy/75">
                  {more}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {(more || prev || next) && (
          <div className="flex items-center justify-between gap-3 border-t border-navy/10 px-6 py-4 md:px-7">
            {more ? (
              <button
                onClick={() => setExpanded((v) => !v)}
                className="rounded-full bg-navy px-4 py-2 text-sm font-semibold text-lily transition hover:bg-navy-deep"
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
                      className="grid h-9 w-9 place-items-center rounded-full border border-navy/15 text-navy transition hover:bg-navy hover:text-lily"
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
      </motion.section>
    </div>
  );
}
