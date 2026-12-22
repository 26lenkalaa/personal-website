"use client";

import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { stationIndex, stations } from "@/content/stations";
import { markRoomReady } from "@/lib/roomReady";
import { usePath } from "@/lib/usePath";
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

/**
 * A pre-rendered picture of the room, for visitors whose browser would draw the
 * 3D room on the CPU (a few frames a second after a ten-second wait) or can't
 * draw it at all. The overview has a real link on each station, laid over the
 * picture so they track it as it scales; each station's page shows that
 * station's close-up behind its card, as the live room would.
 */
export function StillRoom({ onLoad3D }: { onLoad3D?: () => void }) {
  const pathname = usePath();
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
  const index = stationIndex(pathname);
  const key = index >= 0 ? stations[index].href.slice(1) : "home";
  const src = `${withBase(`/stills/${set.images[key]}`)}?v=${manifest.v}`;

  // object-fit: cover, worked out by hand so the links follow the picture.
  const scale = size.w && size.h ? Math.max(size.w / set.w, size.h / set.h) : 0;
  const offX = (size.w - set.w * scale) / 2;
  const offY = (size.h - set.h * scale) / 2;
  const place = (s: Spot) => {
    const clamp = (v: number, max: number) => Math.min(Math.max(v, 56), Math.max(56, max - 56));
    return { left: clamp(offX + s.x * set.w * scale, size.w), top: clamp(offY + s.y * set.h * scale, size.h) };
  };

  // The picture counts as "the room is ready" for everything waiting on it.
  const img = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const el = img.current;
    if (!el) return;
    if (el.complete && el.naturalWidth) markRoomReady();
    else {
      el.addEventListener("load", markRoomReady, { once: true });
      el.addEventListener("error", markRoomReady, { once: true });
    }
  }, [src]);

  return (
    <div ref={box} data-still-room className="absolute inset-0 overflow-hidden bg-night">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img ref={img} key={src} src={src} alt="" decoding="async" className="still-fade absolute inset-0 h-full w-full object-cover" />
      {index < 0 && scale > 0 && (
        <ul className="absolute inset-0 m-0 list-none p-0">
          {stations.map((s) => {
            const spot = set.spots[s.href.slice(1)];
            if (!spot) return null;
            return (
              <li key={s.href} className="absolute" style={{ ...place(spot), transform: "translate(-50%, -50%)" }}>
                <Link
                  href={s.href}
                  aria-label={SPOT_NAMES[s.href]}
                  className="group flex flex-col items-center gap-1.5 [text-shadow:0_2px_10px_rgba(7,11,26,0.95)]"
                >
                  <span className="rounded-md bg-navy-deep/80 px-3 py-1.5 font-sans text-lg font-bold uppercase leading-none tracking-wider text-lily transition group-hover:bg-gold group-hover:text-navy-deep group-focus-visible:bg-gold group-focus-visible:text-navy-deep">
                    {s.section}
                  </span>
                  <span className="h-4 w-4 rounded-full border-2 border-gold bg-gold/30 transition group-hover:scale-125" />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
      {onLoad3D && (
        <button
          type="button"
          onClick={onLoad3D}
          className="absolute left-4 top-16 z-10 rounded-[3px] border border-lily/40 bg-navy-deep/80 px-3.5 py-2 text-base font-semibold text-lily backdrop-blur-sm hover:border-gold hover:text-gold"
        >
          Load the 3D room anyway
        </button>
      )}
    </div>
  );
}
