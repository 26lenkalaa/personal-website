"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { stationIndex, stations } from "@/content/stations";
import { markRoomReady } from "@/lib/roomReady";
import { withBase } from "@/lib/withBase";
import manifest from "../../../public/stills/manifest.json";

type Spot = { x: number; y: number };
type StillSet = { w: number; h: number; images: Record<string, string>; spots: Record<string, Spot> };
const sets = manifest.sets as { desktop: StillSet; phone: StillSet };

// Where each station's link sits in the overview, in the order of the bottom bar.
const SPOT_NAMES: Record<string, string> = {
  "/about": "About: my locker",
  "/projects": "Projects: the trophy cabinet",
  "/resume": "Resume: the tactics board",
  "/blog": "Blog: the boot room",
  "/contact": "Contact: the tunnel",
};

// The phone-shaped pictures are for screens taller than wide (StillRoom below
// picks its links' set the same way, from its measured box); as a media query,
// so the static HTML asks for the right one before any code has run.
const PHONE_MEDIA = "(max-aspect-ratio: 20/19)";
const stillUrl = (set: StillSet, key: string) => `${withBase(`/stills/${set.images[key]}`)}?v=${manifest.v}`;
/** Which picture a page shows: its station's close-up, or the overview. */
const stillKey = (path: string) => {
  const index = stationIndex(path);
  return index >= 0 ? stations[index].href.slice(1) : "home";
};

// A tiny copy of each picture (WebP, base64, by "<set>/<key>"), made from the
// stills at build time (next.config.ts). A page's HTML carries its own two
// (wide and tall) in a <style> in its head: blurred and stretched over the
// screen, they're a soft view of the room from the first paint, before the
// picture itself has downloaded (on a slow connection that took seconds, over
// a near-black screen). About 1 KB a page.
const placeholders: Record<string, string> = JSON.parse(process.env.NEXT_PUBLIC_STILL_PLACEHOLDERS || "{}");
function placeholderCss(key: string) {
  const wide = placeholders[`desktop/${key}`];
  const tall = placeholders[`phone/${key}`];
  if (!wide || !tall) return null;
  // (per picture: React keeps every page's <style> once it's added, so each says which it's for)
  const at = `[data-still-ph="${key}"]`;
  return `${at}{background-image:url(data:image/webp;base64,${wide})}@media ${PHONE_MEDIA}{${at}{background-image:url(data:image/webp;base64,${tall})}}`;
}

/**
 * Fetches a page's picture ahead of time, at low priority, so it's there at
 * once when that page comes up (the simple view's way back to the room).
 */
export function warmStill(path: string) {
  const img = new Image();
  img.fetchPriority = "low";
  img.src = stillUrl(window.matchMedia(PHONE_MEDIA).matches ? sets.phone : sets.desktop, stillKey(path));
}

type Props = {
  /** The page whose picture shows. */
  path: string;
  mode?: "still" | "backdrop";
  /** Offered where the live room is drawn on the CPU: starts it. */
  onLoad3D?: () => void;
  /** The live room didn't come up: why, and a way to try it again. */
  fallback?: { message: string; onRetry: () => void };
  /** The page has a card over the room (every page but the overview). */
  withCard?: boolean;
};

/**
 * A pre-rendered picture of the room, for visitors whose browser would draw the
 * 3D room on the CPU (a few frames a second after a ten-second wait) or can't
 * draw it at all, and wherever the live room didn't come up. The overview has
 * a real link on each station, laid over the picture so they track it as it
 * scales; each station's page shows that station's close-up behind its card,
 * as the live room would.
 *
 * As a "backdrop" it's only the picture, in the page's HTML from the first
 * paint: under the loader while the code arrives and the live room builds,
 * and behind a not-found page's card.
 */
export function StillRoom({ path, mode = "still", onLoad3D, fallback, withCard = false }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const measure = () => setSize({ w: el.clientWidth, h: el.clientHeight });
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Tall screens get the phone-shaped pictures, wide ones the desktop pair.
  const set = size.h > size.w * 0.95 ? sets.phone : sets.desktop;
  const key = stillKey(path);
  const overview = key === "home";
  const still = mode === "still";
  const css = placeholderCss(key);

  // object-fit: cover, worked out by hand so the links follow the picture.
  const scale = size.w && size.h ? Math.max(size.w / set.w, size.h / set.h) : 0;
  const offX = (size.w - set.w * scale) / 2;
  const offY = (size.h - set.h * scale) / 2;
  const place = (s: Spot) => ({ left: offX + s.x * set.w * scale, top: offY + s.y * set.h * scale });
  // A station can be out of frame (a phone's overview shows only part of the
  // room). Its link then stays in the page for screen readers, and the bottom
  // bar's links reach it by touch.
  const inFrame = (p: { left: number; top: number }) => p.left > 50 && p.left < size.w - 50 && p.top > 40 && p.top < size.h - 40;

  // The picture counts as "the room is ready" for everything waiting on it
  // (as the quick view; as a backdrop, the live room says when it's ready).
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const el = img.current;
    if (!el || !still) return;
    if (el.complete && el.naturalWidth) markRoomReady();
    else {
      el.addEventListener("load", markRoomReady, { once: true });
      el.addEventListener("error", markRoomReady, { once: true });
      return () => {
        el.removeEventListener("load", markRoomReady);
        el.removeEventListener("error", markRoomReady);
      };
    }
  }, [still, key]);

  return (
    <div
      ref={box}
      data-still-room={still ? "" : undefined}
      data-backdrop={still ? undefined : ""}
      aria-hidden={still ? undefined : true}
      className="absolute inset-0 overflow-hidden"
    >
      {/* Hoisted into the head by React, where it doesn't count towards the
          size at which React holds the page's card back (see layout.tsx). */}
      {css && (
        <style href={`still-ph-${key}`} precedence="still">
          {css}
        </style>
      )}
      <div data-still-ph={key} aria-hidden className="still-ph" />
      {/* The same element from the first paint on: kept (not re-keyed) from
          backdrop to picture view and from station to station, so the browser
          keeps showing the last picture until the next has loaded. Asked for
          ahead of everything but the page's styles: it's the first screen. */}
      <picture>
        <source media={PHONE_MEDIA} srcSet={stillUrl(sets.phone, key)} />
        <img ref={img} src={stillUrl(sets.desktop, key)} alt="" fetchPriority="high" className="absolute inset-0 h-full w-full object-cover" />
      </picture>
      {still && overview && scale > 0 && (
        <ul className="absolute inset-0 m-0 list-none p-0">
          {stations.map((s) => {
            const spot = set.spots[s.href.slice(1)];
            if (!spot) return null;
            const at = place(spot);
            const seen = inFrame(at);
            return (
              <li key={s.href} className={seen ? "absolute" : "sr-only"} style={seen ? { ...at, transform: "translate(-50%, -50%)" } : undefined}>
                <Link
                  href={s.href}
                  aria-label={SPOT_NAMES[s.href]}
                  className="group relative flex h-24 w-24 items-center justify-center rounded-full"
                >
                  {/* a gold ring on the object; the signs in the picture already name it */}
                  <span className="h-5 w-5 rounded-full border-2 border-gold bg-gold/25 shadow-[0_0_0_4px_rgba(7,11,26,0.35)] transition group-hover:scale-125 group-hover:bg-gold/60 group-focus-visible:scale-125 group-focus-visible:bg-gold/60" />
                  <span className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 whitespace-nowrap rounded-md bg-navy-deep/85 px-3 py-1.5 font-label text-lg font-bold uppercase leading-none tracking-wider text-lily opacity-0 transition group-hover:opacity-100 group-focus-visible:opacity-100">
                    {s.section}
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {still && (fallback || onLoad3D) && (
        // (where it sits on each kind of screen, clear of the card and the corners: .room-note in globals.css)
        <div className="room-note" data-card={withCard ? "" : undefined} data-room-fallback={fallback ? "" : undefined}>
          {fallback ? (
            // The live room was asked for but didn't come up: said plainly, and
            // the choice is kept, so the next visit tries it again.
            <>
              <p className="rounded-[3px] bg-navy-deep/90 px-3 py-1.5 font-label text-[15px] tracking-wide text-lily/90">{fallback.message}</p>
              <button type="button" onClick={fallback.onRetry} className={NOTE_BUTTON}>
                Try the live room again <span aria-hidden>→</span>
              </button>
            </>
          ) : (
            // An invitation, not a fallback notice: this device draws 3D without a
            // graphics card, so the room opens as a picture first (instant, and
            // every spot works); the live room is one tap away for anyone who wants it.
            <>
              <button type="button" onClick={onLoad3D} className={NOTE_BUTTON}>
                Step into the live 3D room <span aria-hidden>→</span>
              </button>
              <p className="rounded-[3px] bg-navy-deep/70 px-2.5 py-1 font-label text-[13px] tracking-wide text-lily/85 backdrop-blur-sm">
                Picture view: a still of the room, for devices without a graphics card
              </p>
            </>
          )}
        </div>
      )}
    </div>
  );
}

const NOTE_BUTTON =
  "inline-flex items-center gap-2 rounded-[3px] border border-gold/70 bg-navy-deep/85 px-4 py-2.5 font-label text-base font-semibold tracking-wide text-lily shadow-[0_8px_24px_-12px_rgba(0,0,0,0.8)] backdrop-blur-sm transition hover:border-gold hover:bg-navy hover:text-gold pointer-coarse:min-h-11";
