"use client";

import dynamic from "next/dynamic";
import { TYPE } from "./looks";
import Link from "next/link";
import { BallLoader } from "@/components/SoccerBall";
import { force3DRoom, forget3DRoom, getWebGLSupport, remember3DRoom, setSoftwareRenderer } from "@/lib/renderTier";
import { markRoomReady, resetRoomReady, useRoomReady } from "@/lib/roomReady";
import { StillRoom } from "./StillRoom";
import { usePath } from "@/lib/usePath";
import { Component, useEffect, useState, useSyncExternalStore, type ReactNode } from "react";


// The loader overlay below covers the wait, so the dynamic import shows nothing itself.
// A dropped request for the room's code is retried once before giving up.
const loadScene = () => import("./Scene").catch(() => new Promise((resolve) => setTimeout(resolve, 1200)).then(() => import("./Scene")));
const Scene = dynamic(loadScene, { ssr: false, loading: () => null });

/**
 * The room's textures letter in the page's faces, at weights the first screen
 * may not use (see TYPE in looks.ts), so load them explicitly before drawing;
 * a font that fails to load just falls back. (The still needs none of this.)
 */
function loadRoomFonts() {
  const root = getComputedStyle(document.documentElement);
  const face = (v: string) => root.getPropertyValue(v).trim();
  const wanted = [`700 64px ${face("--font-barlow")}`, `500 64px ${face("--font-barlow")}`, `700 64px ${face("--font-cormorant")}`];
  for (const f of Object.values(TYPE)) wanted.push(`${f.weight} 64px ${face(f.family)}`);
  return Promise.all(wanted.map((f) => document.fonts.load(f).catch(() => []))).then(() => document.fonts.ready);
}

/** Shown instead of the room when the browser can't draw 3D, or drawing it failed. */
function NoWebGL({
  message = "This browser can't show the 3D room, but everything is in the simple view.",
  retry = false,
}: {
  message?: string;
  retry?: boolean;
}) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="max-w-sm text-lily/80">{message}</p>
      <div className="flex flex-wrap justify-center gap-3">
        {retry && (
          <button type="button" onClick={() => window.location.reload()} className="rounded-[3px] bg-lily px-5 py-2.5 font-semibold text-navy">
            Reload the room
          </button>
        )}
        <Link
          href="/simple"
          className={retry ? "rounded-[3px] border border-lily/40 px-5 py-2.5 font-semibold text-lily" : "rounded-[3px] bg-lily px-5 py-2.5 font-semibold text-navy"}
        >
          Open the simple view
        </Link>
      </div>
    </div>
  );
}

// A deploy replaces the site's code files; a page opened just before it can
// ask for one that no longer exists. Reloading picks up the new version.
const RELOADED = "clubhouse-reloaded-for-new-version";
const isStaleCode = (error: Error) =>
  error.name === "ChunkLoadError" || /loading (css )?chunk|dynamically imported module|importing a module script failed/i.test(error.message);

/**
 * If anything in the 3D room throws, offer a reload and the simple view
 * instead of a blank page. (Single objects that fail to load are already left
 * out on their own; see Optional.) If the room's code itself couldn't load
 * because a new version was deployed mid-visit, reload once automatically.
 */
class RoomErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    try {
      if (isStaleCode(error) && !sessionStorage.getItem(RELOADED)) {
        sessionStorage.setItem(RELOADED, "1");
        window.location.reload();
        return;
      }
    } catch {
      // storage blocked: fall through to the message
    }
    // Clear the loading overlay so it can't sit on top of this message.
    markRoomReady();
  }
  render() {
    return this.state.failed ? (
      <NoWebGL retry message="The room didn't load properly. Reloading usually fixes it, and everything is in the simple view too." />
    ) : (
      this.props.children
    );
  }
}

// Every section, so nothing waits on the room.
const quickLinks = [
  { href: "/about", label: "About" },
  { href: "/projects", label: "Projects" },
  { href: "/resume", label: "Resume" },
  { href: "/blog", label: "Blog" },
  { href: "/contact", label: "Contact" },
  { href: "/simple", label: "Simple view" },
];

const never = () => () => {};
/** False in the page's HTML and while it hydrates, true from then on. */
const useHydrated = () => useSyncExternalStore(never, () => true, () => false);

// How the room is shown: "wait" until the page's code runs (the page's HTML
// has the still and the loader, so the first paint is already the room);
// then the live room on a GPU ("gpu"), the quick still without one ("still"),
// or the live room drawn on the CPU when the visitor asked for it ("software").
type Tier = "wait" | "still" | "gpu" | "software";

/** After the loader's fade (duration-700), the live room covers the still under it. */
const BACKDROP_MS = 900;

/** The 3D room, fixed behind every page (the simple view covers it). */
export function ClubhouseCanvas() {
  const pathname = usePath();
  const roomReady = useRoomReady();
  const hydrated = useHydrated();
  // exact: /simple/<other> is a 404 the server renders the room for
  const onSimple = pathname === "/simple";
  useEffect(() => {
    if (!roomReady) return;
    try {
      sessionStorage.removeItem(RELOADED);
    } catch {
      // storage blocked: nothing to clear
    }
  }, [roomReady]);

  // Decided as soon as the page's code runs (the still needs nothing else),
  // and not on the simple view: landing there never starts the room. Once
  // started, the room stays for the rest of the visit (hidden and paused on
  // the simple view), so coming back from it is instant.
  const [awake, setAwake] = useState(false);
  if (hydrated && !onSimple && !awake) setAwake(true);
  // the visitor's own pick this visit ("Step into the live 3D room", or back to the quick view)
  const [picked, setPicked] = useState<"still" | "3d" | null>(null);
  const support = awake ? getWebGLSupport() : null;
  const tier: Tier =
    support === null
      ? "wait"
      : support === "gpu"
        ? "gpu"
        : support === "software" && (picked ?? (force3DRoom() ? "3d" : "still")) === "3d"
          ? "software"
          : "still";
  const live = tier === "gpu" || tier === "software";

  // The live room's textures letter in the page fonts, so it waits for them;
  // its code downloads meanwhile.
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    if (!live) return;
    setSoftwareRenderer(tier === "software");
    let alive = true;
    void loadScene().catch(() => {}); // (the dynamic import below finds it loaded)
    loadRoomFonts().then(() => alive && setFontsReady(true));
    return () => {
      alive = false;
    };
  }, [live, tier]);

  // The still stays under the live room until the room has drawn and the
  // loader has faded off it (then it's only in the way: the browser would
  // keep compositing it under the canvas).
  const [coveredFor, setCoveredFor] = useState<Tier | null>(null);
  useEffect(() => {
    if (!live || !roomReady) return;
    const t = setTimeout(() => setCoveredFor(tier), BACKDROP_MS);
    return () => clearTimeout(t);
  }, [live, roomReady, tier]);
  const covered = live && roomReady && coveredFor === tier;

  // If the room still isn't up after a while, say so and offer a way round it.
  // (Drawing on the CPU is slow anyway, and says so from the start.)
  const loading = tier === "wait" || !roomReady;
  const [slowAfter, setSlowAfter] = useState<Tier | null>(null);
  useEffect(() => {
    if (!loading || onSimple) return;
    const t = setTimeout(() => setSlowAfter(tier), tier === "software" ? 40000 : 12000);
    return () => clearTimeout(t);
  }, [loading, onSimple, tier]);
  const slow = slowAfter === tier;

  const toStill = () => {
    forget3DRoom();
    setPicked("still");
    setSlowAfter(null);
  };

  if (onSimple && !awake) return null;
  const hidden = onSimple; // the simple view covers the room: hidden, paused, out of reach
  return (
    <div
      data-room
      className="fixed inset-0 z-0"
      // visibility, not display: the canvas keeps its size, so nothing is rebuilt on the way back
      style={hidden ? { visibility: "hidden" } : undefined}
      aria-hidden={hidden || undefined}
      inert={hidden}
    >
      {!covered && (
        <StillRoom
          mode={tier === "still" ? "still" : "backdrop"}
          onLoad3D={
            support === "software"
              ? () => {
                  remember3DRoom();
                  resetRoomReady(); // the loader shows again until the room has drawn
                  setPicked("3d");
                }
              : undefined
          }
        />
      )}
      {live && fontsReady && (
        <RoomErrorBoundary>
          <Scene software={tier === "software"} paused={hidden} />
        </RoomErrorBoundary>
      )}
      {/* One loader for the whole wait (code, fonts, shaders), so the ball
          never restarts mid-bounce. It dims the still under it, and fades
          out once the room (or, as the quick view, its picture) is up. */}
      <div
        aria-hidden={!loading}
        inert={!loading}
        // the still shows through, dimmed, and darker in the middle so the loader's text reads
        style={{ background: "radial-gradient(ellipse 30rem 19rem at 50% 50%, rgb(7 11 26 / 0.9), rgb(7 11 26 / 0.84) 45%, rgb(7 11 26 / 0.6))" }}
        // the quick view's picture is already there under it: a short fade; the live room's reveal takes its time
        className={`absolute inset-0 transition-opacity ${tier === "still" ? "duration-300" : "duration-700"} ${loading ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        <BallLoader
          label={
            slow ? (
              "This is taking longer than usual…"
            ) : tier === "software" ? (
              // said up front: the wait is expected here, not a fault
              <>
                Loading the room…{" "}
                <span className="mt-1 block text-lily/70">No graphics card found, so it&rsquo;s drawn in software. That takes a few seconds.</span>
              </>
            ) : (
              "Loading the room…"
            )
          }
        >
          {/* Navigation never waits on the 3D room. (The links' look is set
              once, here: this is in every page's HTML, and a page whose HTML
              outside its card passes ~12.8 KB has its card held back until
              the code runs, so without JavaScript it never showed.) */}
          <nav className="mt-4 flex max-w-xs flex-wrap justify-center gap-x-4 gap-y-2 px-4 text-sm [&>a]:text-lily/70 [&>a]:underline [&>a]:decoration-lily/25 [&>a]:underline-offset-4 [&>a]:transition [&>a:hover]:text-lily">
            {quickLinks.map((l) => (
              <Link key={l.href} href={l.href}>
                {l.label}
              </Link>
            ))}
          </nav>
          {tier === "software" && <QuickViewButton onClick={toStill} className="mt-4" />}
        </BallLoader>
      </div>
      {/* Drawn on the CPU, the live room is slow to move about: the quick
          view stays one click away in the overview, where the still keeps its
          way back here (an empty top corner; on a phone, clear of the sound
          switch in that corner: beside it, or upright, above the hint over the dock). */}
      {tier === "software" && roomReady && pathname === "/" && (
        <div className="absolute right-4 top-4 z-10 phone:right-[calc(var(--safe-r)+3.5rem)] phone:top-[var(--safe-t)] upright:bottom-[calc(var(--safe-b)+6.5rem)] upright:left-1/2 upright:right-auto upright:top-auto upright:-translate-x-1/2">
          <QuickViewButton onClick={toStill} className="phone:min-h-11" />
        </div>
      )}
    </div>
  );
}

/** Back from the live room drawn on the CPU to the quick still (remembered from then on). */
function QuickViewButton({ onClick, className = "" }: { onClick: () => void; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${className} rounded-[3px] border border-lily/25 bg-navy-deep/80 px-3 py-1.5 font-label text-[14px] tracking-wide text-lily/85 transition hover:border-gold hover:text-gold`}
    >
      Switch to the quick view
    </button>
  );
}
