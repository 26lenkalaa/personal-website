"use client";

import { m } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useSyncExternalStore } from "react";
import { Arrow } from "@/components/Arrow";
import type { Post } from "@/content/posts";
import { postDate, readingMinutes } from "@/lib/postFormat";

const INK = "#1d3aa0"; // the team sheet's ballpoint blue, for the signature

/** A thin gold rule with a reed growing from it, under the title. */
function ReedRule() {
  return (
    <svg viewBox="0 0 220 40" className="mt-8 h-8 w-[180px]" fill="none" stroke="#c9a55a" strokeLinecap="round" aria-hidden>
      <path d="M2 36h216" strokeWidth="1.5" />
      <path d="M30 36c2-10 4-20 9-31" strokeWidth="2" />
      <path d="M39 5l-6-4M38 9l7-5M36 13l-6-4M35 17l7-4" strokeWidth="1.3" />
      <path d="M31 30c-6-3-11-8-14-14M32 26c5-3 10-8 12-14" strokeWidth="1.6" />
    </svg>
  );
}

const DROP_CAP = "font-display text-[66px] font-extrabold leading-[0.78] text-navy";

/**
 * The opening paragraph, with a drop cap. A first word of two letters is
 * dropped whole: "Ao Ashi" with only its A dropped read as "A / o Ashi".
 */
function Opening({ text }: { text: string }) {
  const word = text.split(" ", 1)[0];
  if (word.length <= 2) {
    return (
      <p>
        <span className={`float-left mr-3 mt-1.5 ${DROP_CAP}`}>{word}</span>
        {text.slice(word.length)}
      </p>
    );
  }
  return (
    <p className="first-letter:float-left first-letter:mr-3 first-letter:mt-1.5 first-letter:font-display first-letter:text-[66px] first-letter:font-extrabold first-letter:leading-[0.78] first-letter:text-navy">
      {text}
    </p>
  );
}

const never = () => () => {};

/**
 * A blog post, opened like a book: a page over the dimmed room, sized for
 * reading. Escape, or a click on the dimmed room beside the page, goes back
 * to the board (or to the simple view, when the post was opened from there),
 * and the arrow keys don't flip around the room while you read.
 */
export function PostView({ post, number }: { post: Post; number: number }) {
  const router = useRouter();
  const scroller = useRef<HTMLDivElement>(null);
  // Opened from the simple view (its link says so with ?from=simple): the way
  // back is to the simple view, not into the 3D room, which the visitor chose
  // to skip (and which takes a while to load without a GPU).
  const fromSimple = useSyncExternalStore(never, () => new URLSearchParams(window.location.search).get("from") === "simple", () => false);
  const back = fromSimple ? { href: "/simple#writing", label: "Back to the simple view" } : { href: "/blog", label: "Back to the board" };
  // Set once Escape has sent the post back to the board: pressed again before
  // the board has come up, Escape carries on to the room (as on the cards).
  const leaving = useRef(false);

  useEffect(() => {
    // so the arrow keys, Page Down and Space scroll the page straight away
    scroller.current?.focus({ preventScroll: true });
    const onKey = (e: KeyboardEvent) => {
      if (document.querySelector("dialog[open]")) return;
      if (e.key === "Escape") {
        e.stopImmediatePropagation();
        router.push(leaving.current && !fromSimple ? "/" : back.href);
        leaving.current = true;
      } else if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.stopImmediatePropagation();
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [router, fromSimple, back.href]);

  const signoff = post.signoff ?? [];
  const link = "inline-flex items-center gap-1.5 rounded-[3px] text-sm font-semibold text-navy/70 transition hover:text-navy";

  return (
    <div
      ref={scroller}
      tabIndex={-1}
      // A click on the dimmed room around the page closes it, like Escape (and
      // like the enlarged pictures, which close on a click beside them).
      onClick={(e) => {
        if (e.target === e.currentTarget) router.push(back.href);
      }}
      className="fixed inset-0 z-40 overflow-y-auto bg-night/75 outline-none"
    >
      <m.article
        // shown as is without JavaScript (see the layout's noscript style)
        data-enter=""
        initial={{ opacity: 0, y: 24 }}
        animate={{ opacity: 1, y: 0 }}
        // a beat for the camera to reach the shelf, then the page opens
        transition={{ duration: 0.55, delay: 0.45, ease: [0.22, 1, 0.36, 1] }}
        className="relative mx-auto min-h-full max-w-[720px] overflow-hidden bg-paper px-6 pb-14 pt-7 text-navy shadow-[0_40px_80px_-30px_rgba(0,0,0,0.8)] [--focus-ring:var(--navy)] md:my-12 md:min-h-0 md:rounded-3xl md:px-16 md:pb-16 md:pt-10"
      >
        {/* faint paper grain, like the cards */}
        <svg aria-hidden className="pointer-events-none absolute inset-0 h-full w-full opacity-[0.05] mix-blend-multiply">
          <filter id="post-grain">
            <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" stitchTiles="stitch" />
          </filter>
          <rect width="100%" height="100%" filter="url(#post-grain)" />
        </svg>

        <div className="relative">
          <div className="flex items-center justify-between gap-4">
            <Link href={back.href} className={link}>
              <Arrow dir="left" /> {back.label}
            </Link>
            <Link
              href="/"
              aria-label="Back to the room"
              title="Back to the room"
              className="-mr-2 grid h-9 w-9 place-items-center rounded-[3px] text-navy/70 transition hover:bg-navy/5 hover:text-navy"
            >
              <Arrow dir="close" className="h-3.5 w-3.5" />
            </Link>
          </div>

          <header className="mt-10 md:mt-14">
            <p className="text-xs font-semibold uppercase tracking-[0.16em] text-navy/70">Blog · No. {number}</p>
            <h1 className="mt-3 font-display text-[44px] font-extrabold leading-[1.02] tracking-tight md:text-[60px]">{post.title}</h1>
            <p className="mt-4 text-sm text-navy/70">
              <time dateTime={post.date}>{postDate(post.date)}</time> · {readingMinutes(post)} min read
            </p>
            <ReedRule />
          </header>

          <div className="mt-8 space-y-6 text-[17px] leading-[1.8] text-navy/85 md:text-[18px]">
            {post.body.map((paragraph, i) => (i === 0 ? <Opening key={i} text={paragraph} /> : <p key={i}>{paragraph}</p>))}
          </div>

          {signoff.length > 0 && (
            <footer className="mt-12 text-[17px] text-navy/85 md:text-[18px]">
              {signoff.slice(0, -1).map((line) => (
                <p key={line}>{line}</p>
              ))}
              {/* the name, as a signature */}
              <p className="mt-2 font-marker text-[26px] leading-tight" style={{ color: INK }}>
                {signoff[signoff.length - 1]}
              </p>
            </footer>
          )}

          <nav aria-label="Leave the post" className="mt-14 flex flex-wrap items-center justify-between gap-3 border-t border-navy/10 pt-6">
            <Link href="/blog" className={link}>
              <Arrow dir="left" /> All posts
            </Link>
            <Link
              href={fromSimple ? back.href : "/"}
              className="inline-flex items-center gap-1.5 rounded-[3px] bg-navy px-4 py-2 text-sm font-semibold text-lily transition hover:bg-navy-deep"
            >
              {fromSimple ? back.label : "Back to the room"} <Arrow />
            </Link>
          </nav>
        </div>
      </m.article>
    </div>
  );
}
