"use client";

import { m } from "motion/react";
import { useSyncExternalStore } from "react";
import Link from "next/link";
import { projects } from "@/content/projects";
import { site } from "@/content/site";
import { Arrow } from "@/components/Arrow";

const INK = "#1d3aa0"; // ballpoint blue for the handwriting

const STORE_KEY = "clipboard-tucked";

// Tucked away or pulled out is remembered between visits, in localStorage; a
// first-time visitor gets it pulled out. These let React read the choice.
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
      <text x="40" y="56" textAnchor="middle" fill={INK} stroke="none" fontSize="20" style={{ fontFamily: "var(--font-barlow)" }}>
        {site.number}
      </text>
    </svg>
  );
}

function Row({ num, children, href }: { num: string; children: React.ReactNode; href: string }) {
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
  // Tucked away: the clip and the sheet's "TEAM SHEET" heading peek out of the corner.
  // Remembered between visits.
  const tucked = useSyncExternalStore(subscribeTucked, readTucked, () => false);
  const toggle = () => writeTucked(!tucked);

  return (
    <m.div
      initial={{ opacity: 0, y: 60, rotate: -9 }}
      animate={{ opacity: 1, y: tucked ? "calc(100% - 104px)" : 0, rotate: tucked ? -2 : -4 }}
      exit={{ opacity: 0, y: 60, rotate: -9 }}
      transition={{ type: "spring", stiffness: 140, damping: 16, delay: tucked ? 0 : 0.3 }}
      className="pointer-events-auto fixed bottom-[-12px] left-[2vw] z-10 hidden w-[250px] md:block"
    >
      {/* Click the board (anywhere but a link) to tuck it away or pull it back
          out; the metal clip is the keyboard and screen-reader control. */}
      <div
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("a, button")) return;
          toggle();
        }}
        className={`cursor-pointer origin-bottom transition-transform duration-500 [transition-timing-function:cubic-bezier(.34,1.56,.64,1)] ${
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
          {/* metal clip: the toggle */}
          <button
            type="button"
            onClick={toggle}
            aria-expanded={!tucked}
            aria-label={tucked ? "Show the team sheet" : "Hide the team sheet"}
            // Focus: a thick gold ring with a dark inner edge and a soft gold glow,
            // so it stands out against the light metal, the wooden board and the
            // dark room alike, even on a big screen.
            className="absolute -top-3 left-1/2 h-9 w-28 -translate-x-1/2 rounded-lg bg-[linear-gradient(180deg,#eef1f5,#a9b0ba)] shadow-[0_3px_6px_rgba(0,0,0,0.35)] outline-none transition hover:-translate-y-0.5 focus-visible:-translate-y-0.5 focus-visible:shadow-[0_0_0_3px_#0c1636,0_0_0_7px_#c9a55a,0_0_24px_8px_rgba(201,165,90,0.55)]"
          >
            <span className="absolute inset-x-4 top-2 h-2 rounded-full bg-[#7d8590]/60" />
            <span className="absolute bottom-1.5 left-3 h-2.5 w-2.5 rounded-full bg-[#8d949e]" />
            <span className="absolute bottom-1.5 right-3 h-2.5 w-2.5 rounded-full bg-[#8d949e]" />
          </button>

          {/* the sheet (out of the tab order while tucked away) */}
          <div
            inert={tucked}
            className="relative rounded-[3px] px-3.5 pb-4 pt-3 text-navy shadow-[0_1px_3px_rgba(0,0,0,0.25)] [--focus-ring:var(--navy)]"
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
              </div>
              <div className="-mr-2 -mt-2 rotate-6 scale-75">
                <ShirtDoodle />
              </div>
            </div>

            <div className="mt-1 flex items-baseline justify-between gap-2">
              <p className="font-marker text-[12px] tracking-wider text-navy">STARTING XI</p>
              {/* the cabinet's overview of every project */}
              {/* At least 24px tall, the minimum size for something to click or tap. */}
              <Link href="/projects" className="group inline-flex min-h-6 items-center gap-1 font-marker text-[11px] uppercase tracking-wider" style={{ color: INK }}>
                <span className="bg-[linear-gradient(transparent_60%,rgba(201,165,90,0.45)_60%)] bg-[length:0%_100%] bg-no-repeat transition-[background-size] duration-300 group-hover:bg-[length:100%_100%]">
                  all projects
                </span>
                <Arrow className="h-3 w-3" />
              </Link>
            </div>
            <ul>
              {projects.map((p, i) => (
                <Row key={p.slug} num={String(9 + i)} href={`/projects/${p.slug}`}>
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
    </m.div>
  );
}
