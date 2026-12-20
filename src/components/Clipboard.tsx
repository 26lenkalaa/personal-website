"use client";

import { motion } from "motion/react";
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { projects } from "@/content/projects";
import { site } from "@/content/site";

const INK = "#1d3aa0"; // ballpoint blue for the handwriting
const STORE_KEY = "clipboard-tucked";

// The tucked/pulled-out choice lives in localStorage; these let React read it.
function readTucked() {
  try {
    return localStorage.getItem(STORE_KEY) === "1";
  } catch {
    return false;
  }
}
function writeTucked(value: boolean) {
  try {
    localStorage.setItem(STORE_KEY, value ? "1" : "0");
  } catch {
    /* storage unavailable: the change still applies until reload */
  }
  window.dispatchEvent(new Event(STORE_KEY));
}
function subscribeTucked(onChange: () => void) {
  window.addEventListener(STORE_KEY, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(STORE_KEY, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const club = [
  { pos: "GK", label: "about", href: "/about" },
  { pos: "DEF", label: "resume", href: "/resume" },
  { pos: "MID", label: "blog", href: "/blog" },
  { pos: "FWD", label: "contact", href: "/contact" },
];

/** A little hand-drawn shirt in the corner of the sheet. */
function ShirtDoodle() {
  return (
    <svg viewBox="0 0 80 80" className="h-16 w-16" fill="none" stroke={INK} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <path d="M27 10c4 5 9 7 13 7s9-2 13-7l15 8-6 14-8-4 1 40H25l1-40-8 4-6-14z" />
      <path d="M33 12c2 4 4 6 7 6s5-2 7-6" />
      <text x="40" y="56" textAnchor="middle" fill={INK} stroke="none" fontSize="20" style={{ fontFamily: "var(--nf-marker)" }}>
        {site.number}
      </text>
    </svg>
  );
}

function Row({ num, children, href, note }: { num: string; children: React.ReactNode; href: string; note?: string }) {
  return (
    <li>
      <Link
        href={href}
        className="group flex items-baseline gap-2 whitespace-nowrap font-marker text-[14px] uppercase leading-[25px] tracking-wide"
        style={{ color: INK }}
      >
        <span className="w-7 shrink-0 text-right font-marker text-[11px] text-navy/80">{num}</span>
        <span className="flex flex-col">
          <span className="w-fit bg-[linear-gradient(transparent_60%,rgba(201,165,90,0.45)_60%)] bg-[length:0%_100%] bg-no-repeat transition-[background-size] duration-300 group-hover:bg-[length:100%_100%]">
            {children}
          </span>
          {note && (
            <span className="-mt-1 mb-0.5 font-sans text-[11px] normal-case leading-tight tracking-normal text-navy/65">
              {note}
            </span>
          )}
        </span>
      </Link>
    </li>
  );
}

/**
 * A coach's clipboard leaning in the corner: the team sheet doubles as the
 * site's menu, the way a café menu would.
 */
export function Clipboard() {
  // Tucked away: only the clip and the top of the board peek out of the corner.
  // Remembered between visits.
  const tucked = useSyncExternalStore(subscribeTucked, readTucked, () => false);
  const toggle = () => writeTucked(!tucked);

  return (
    <motion.div
      initial={{ opacity: 0, y: 60, rotate: -9 }}
      animate={{ opacity: 1, y: tucked ? "calc(100% - 70px)" : 0, rotate: tucked ? -2 : -4 }}
      exit={{ opacity: 0, y: 60, rotate: -9 }}
      transition={{ type: "spring", stiffness: 140, damping: 16, delay: tucked ? 0 : 0.3 }}
      className="pointer-events-auto fixed bottom-[-12px] left-[2vw] z-10 hidden w-[250px] md:block"
    >
      {/* The board itself is the control: click it (anywhere but a link) to tuck
          it away, click what's peeking out to pull it back up. */}
      <div
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a")) return;
          toggle();
        }}
        role="button"
        tabIndex={0}
        aria-expanded={!tucked}
        aria-label={tucked ? "Pull out the team sheet" : "Tuck the team sheet away"}
        onKeyDown={(e) => {
          if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            toggle();
          }
        }}
        className={`cursor-pointer origin-bottom outline-none transition-transform duration-500 [transition-timing-function:cubic-bezier(.34,1.56,.64,1)] focus-visible:ring-2 focus-visible:ring-lily/60 ${
          tucked ? "hover:-translate-y-4" : "hover:-translate-y-2 hover:rotate-2"
        }`}
      >
        {/* hardboard */}
        <div
          className="relative rounded-[18px] px-3 pb-9 pt-8 shadow-[0_30px_50px_-20px_rgba(0,0,0,0.75),0_4px_10px_rgba(0,0,0,0.35)]"
          style={{
            background:
              "repeating-linear-gradient(100deg, rgba(255,255,255,0.03) 0 3px, rgba(0,0,0,0.04) 3px 7px), linear-gradient(140deg, #9a6a43, #6f4628)",
          }}
        >
          {/* metal clip */}
          <div className="absolute -top-3 left-1/2 h-9 w-28 -translate-x-1/2 rounded-lg bg-[linear-gradient(180deg,#eef1f5,#a9b0ba)] shadow-[0_3px_6px_rgba(0,0,0,0.35)]">
            <div className="absolute inset-x-4 top-2 h-2 rounded-full bg-[#7d8590]/60" />
            <div className="absolute bottom-1.5 left-3 h-2.5 w-2.5 rounded-full bg-[#8d949e]" />
            <div className="absolute bottom-1.5 right-3 h-2.5 w-2.5 rounded-full bg-[#8d949e]" />
          </div>

          {/* the sheet */}
          <div
            className="relative rounded-[3px] px-3.5 pb-4 pt-3 text-navy shadow-[0_1px_3px_rgba(0,0,0,0.25)]"
            style={{
              background:
                "repeating-linear-gradient(180deg, transparent 0 24px, rgba(19,34,87,0.09) 24px 25px), #f7f3ea",
            }}
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="font-marker text-[22px] leading-none tracking-wide text-navy">TEAM SHEET</p>
                <p className="mt-1.5 font-marker text-[11px] uppercase leading-none tracking-wider" style={{ color: INK }}>
                  Season 2026
                </p>
                <p className="mt-1 font-sans text-[11px] leading-tight text-navy/70">
                  Captain: {site.name} · AI &amp; Math, Northeastern
                </p>
              </div>
              <div className="-mr-2 -mt-2 rotate-6 scale-75">
                <ShirtDoodle />
              </div>
            </div>

            <p className="mt-1 font-marker text-[12px] tracking-wider text-navy">STARTING XI</p>
            <ul>
              {projects.map((p, i) => (
                <Row key={p.slug} num={String(9 + i)} href={`/projects/${p.slug}`} note={p.note}>
                  {p.short ?? p.title}
                </Row>
              ))}
            </ul>

            <p className="mt-1.5 font-marker text-[12px] tracking-wider text-navy">THE CLUB</p>
            <ul className="grid grid-cols-2">
              {club.map((c) => (
                <Row key={c.href} num={c.pos} href={c.href}>
                  {c.label}
                </Row>
              ))}
            </ul>

          </div>
        </div>
      </div>
    </motion.div>
  );
}
