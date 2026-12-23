"use client";

import dynamic from "next/dynamic";
import { TYPE } from "./looks";
import Link from "next/link";
import { BallLoader } from "@/components/SoccerBall";
import { force3DRoom, forget3DRoom, getWebGLSupport, remember3DRoom, setSoftwareRenderer } from "@/lib/renderTier";
import { resetRoomReady, useRoomReady } from "@/lib/roomReady";
import { StillRoom, warmStill } from "./StillRoom";
import { usePath } from "@/lib/usePath";
import { Component, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from "react";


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

// A deploy replaces the site's code files; a page opened just before it can
// ask for one that no longer exists. Reloading picks up the new version.
const RELOADED = "clubhouse-reloaded-for-new-version";
const isStaleCode = (error: Error) =>
  error.name === "ChunkLoadError" || /loading (css )?chunk|dynamically imported module|importing a module script failed/i.test(error.message);

/**
 * If anything in the 3D room throws, the still of the room stands in (see
 * ClubhouseCanvas), with a way to try again. (Single objects that fail to
 * load are already left out on their own; see Optional.) If the room's code
 * itself couldn't load because a new version was deployed mid-visit, reload
 * once automatically.
 */
class RoomErrorBoundary extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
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
      // storage blocked: fall through to the still
    }
    this.props.onFail();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

// Every section, so nothing waits on the room.
const quickLinks = [
  { href: "/about", label: "About" },
  { href: "/projects", label: "Projects" },
  { href: "/resume", label: "Resume" },
  { href: "/blog", label: "Blog" },
  { href: "/contact", label: "Contact" },
  { href: "/simple", label: "Quick portfolio view" },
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

// Why the still stands in for a live room that was on its way, said plainly.
type Fallback = "lost" | "slow" | "error";
const FALLBACK_NOTES: Record<Fallback, string> = {
  lost: "The live room lost its graphics, so here’s a picture of it.",
  slow: "The live room was taking too long, so here’s a picture of it.",
  error: "The live room didn’t load properly, so here’s a picture of it.",
};

/**
 * How long the live room gets to come up before the still stands in (ms of
 * the page being on screen; a background tab draws nothing, so its time
 * doesn't count). Drawn on the CPU, about a minute. With a GPU, longer: it's
 * up in seconds there, so a long wait means it's stuck, not slow. Either way
 * not while files are still arriving: a slow connection gets as long as it
 * needs, until nothing has finished downloading for `quiet`.
 */
function patience(tier: Tier) {
  const base = tier === "software" ? { total: 60_000, quiet: 20_000 } : { total: 90_000, quiet: 30_000 };
  try {
    // ("room:patience" in seconds: the tests' way to see it happen without the wait)
    const s = Number(localStorage.getItem("room:patience"));
    if (s > 0) return { total: s * 1000, quiet: Math.min(base.quiet, s * 500) };
  } catch {
    // storage blocked
  }
  return base;
}

/** The 3D room, fixed behind every page (the simple view covers it). */
export function ClubhouseCanvas({ paths }: { /** every real page's path, as the HUD gets them */ paths: string[] }) {
  const pathname = usePath();
  const roomReady = useRoomReady();
  const hydrated = useHydrated();
  // exact: /simple/<other> is a 404
  const onSimple = pathname === "/simple";
  // Any other address isn't a page: GitHub Pages answers it with 404.html.
  // Its card stands on the overview's still, and the room starts on the way
  // back to it, not under the card. ("/about/index.html" is /about/.)
  const notFound = !paths.includes(pathname.replace(/\/index\.html$/, "") || "/");
  // Every page but the overview has a card over the room (a blog post covers it).
  const withCard = pathname !== "/";
  // A blog post opened straight from a link (a shared post) is read on its
  // own: the room, 3 MB behind a page that covers it, waits until the reader
  // leaves the posts, as it does on the simple view. Its still stands behind
  // the post meanwhile. (A post opened from the room keeps the room.)
  const onPost = /^\/blog\/[^/]+$/.test(pathname);
  const [landedOnPost] = useState(onPost);
  useEffect(() => {
    if (!roomReady) return;
    try {
      sessionStorage.removeItem(RELOADED);
    } catch {
      // storage blocked: nothing to clear
    }
  }, [roomReady]);

  // Decided as soon as the page's code runs (the still needs nothing else),
  // and not on the simple view or a not-found page: landing there never
  // starts the room. Once started, the room stays for the rest of the visit
  // (hidden and paused on the simple view), so coming back from it is instant.
  // It starts once the page itself has loaded (its still, fonts and code) and
  // the browser is idle, or 2.5 s after the page's code runs at the latest:
  // started at once, its 3 MB of models and textures shared a phone's
  // connection with the still that's on screen meanwhile, and its code with the
  // page's first paint.
  const [awake, setAwake] = useState(false);
  const readingOnly = landedOnPost && onPost && !awake;
  const wanted = hydrated && !onSimple && !notFound && !readingOnly;
  // Left the room for the simple view before it had started (within its
  // short wait for the page's own load): it starts now, hidden and paused
  // there, so the way back is warm, as it is once the room is up.
  const [wasWanted, setWasWanted] = useState(false);
  if (wanted && !wasWanted) setWasWanted(true);
  if (wasWanted && onSimple && !awake) setAwake(true);
  useEffect(() => {
    if (!wanted || awake) return;
    let idle = 0;
    const go = () => setAwake(true);
    const whenIdle = () => {
      if ("requestIdleCallback" in window) idle = requestIdleCallback(go, { timeout: 800 });
      else go();
    };
    const latest = setTimeout(go, 2500);
    if (document.readyState === "complete") whenIdle();
    else window.addEventListener("load", whenIdle, { once: true });
    return () => {
      clearTimeout(latest);
      window.removeEventListener("load", whenIdle);
      if (idle) cancelIdleCallback(idle);
    };
  }, [wanted, awake]);
  // the visitor's own pick this visit ("Step into the live 3D room", or back to the quick view)
  const [picked, setPicked] = useState<"still" | "3d" | null>(null);
  // The live room didn't come up (or stopped drawing): the still stands in,
  // with a way to try again. The live-room choice is kept: only the quick
  // view button forgets it.
  const [fallback, setFallback] = useState<Fallback | null>(null);
  const [attempt, setAttempt] = useState(0);
  const support = awake ? getWebGLSupport() : null;
  const tier: Tier =
    support === null
      ? "wait"
      : support === "gpu"
        ? "gpu"
        : support === "software" && (picked ?? (force3DRoom() ? "3d" : "still")) === "3d"
          ? "software"
          : "still";
  const live = (tier === "gpu" || tier === "software") && !fallback;
  const hidden = onSimple; // the simple view covers the room: hidden, paused, out of reach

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
  const run = `${tier}:${attempt}`;
  const [coveredFor, setCoveredFor] = useState<string | null>(null);
  useEffect(() => {
    if (!live || !roomReady) return;
    const t = setTimeout(() => setCoveredFor(run), BACKDROP_MS);
    return () => clearTimeout(t);
  }, [live, roomReady, run]);
  const covered = live && roomReady && coveredFor === run;

  // If the room still isn't up after a while, say so and offer a way round it.
  // (Drawing on the CPU is slow anyway, and says so from the start.)
  const loading = tier === "wait" || !roomReady;
  const [slowAfter, setSlowAfter] = useState<string | null>(null);
  useEffect(() => {
    if (!loading || onSimple || notFound || readingOnly) return;
    const t = setTimeout(() => setSlowAfter(run), tier === "software" ? 40000 : 12000);
    return () => clearTimeout(t);
  }, [loading, onSimple, notFound, readingOnly, tier, run]);
  const slow = slowAfter === run;
  // not under a not-found page's card, nor a post read on its own: the still is backdrop enough
  const showLoader = loading && !notFound && !readingOnly;

  // A live room that never comes up mustn't leave the loader up for good (a
  // lost graphics context can stall it silently): after a while the still
  // stands in. See patience() for how long.
  const watching = live && !roomReady && !hidden;
  useEffect(() => {
    if (!watching) return;
    const { total, quiet } = patience(tier);
    let shown = 0; // ms on screen so far
    let lastFile = 0; // ...when a file last finished downloading
    let last = performance.now();
    const files = typeof PerformanceObserver === "undefined" ? null : new PerformanceObserver(() => (lastFile = shown));
    try {
      files?.observe({ type: "resource" });
    } catch {
      // not observable here: the total alone decides
    }
    const tick = setInterval(() => {
      const now = performance.now();
      // (at most a couple of seconds a tick: a page too busy to tick is working, not stuck)
      if (document.visibilityState === "visible") shown += Math.min(now - last, 2000);
      last = now;
      if (shown >= total && shown - lastFile >= quiet) setFallback("slow");
    }, 1000);
    return () => {
      clearInterval(tick);
      files?.disconnect();
    };
  }, [watching, tier, attempt]);

  // The browser can take the room's WebGL context away (a GPU reset, too many
  // pages drawing, a software renderer giving up): the canvas then stays blank
  // and, mid-load, the loader would wait for good. The still stands in. (The
  // capture phase, since the event doesn't bubble; a canvas the room has
  // already let go of is out of the page, so its loss doesn't land here.)
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = box.current;
    if (!el || !live) return;
    const onLost = () => setFallback("lost");
    el.addEventListener("webglcontextlost", onLost, true);
    return () => el.removeEventListener("webglcontextlost", onLost, true);
  }, [live]);

  // On a fresh visit to the simple view the room never starts, but the way
  // back to it should show the overview at once: its picture is fetched
  // while the page is idle (just the picture; the room itself isn't).
  const resting = onSimple && !awake;
  // (the way back from a post read on its own is the blog board: its picture, likewise)
  const warmFor = resting ? "/" : readingOnly ? "/blog" : null;
  useEffect(() => {
    if (!warmFor) return;
    let idle = 0;
    let timer = 0;
    // once the page has loaded and gone quiet (a second later where the browser can't tell when it's idle)
    const warm = () => {
      if ("requestIdleCallback" in window) idle = requestIdleCallback(() => warmStill(warmFor), { timeout: 5000 });
      else timer = setTimeout(() => warmStill(warmFor), 1000) as unknown as number;
    };
    if (document.readyState === "complete") warm();
    else window.addEventListener("load", warm, { once: true });
    return () => {
      window.removeEventListener("load", warm);
      if (idle) cancelIdleCallback(idle);
      clearTimeout(timer);
    };
  }, [warmFor]);

  const toStill = () => {
    forget3DRoom();
    setPicked("still");
    setFallback(null);
    setSlowAfter(null);
  };
  const tryAgain = () => {
    resetRoomReady(); // the loader shows again until the room has drawn
    setFallback(null);
    setAttempt((n) => n + 1);
  };

  if (resting) return null;
  return (
    <div
      ref={box}
      data-room
      className="fixed inset-0 z-0"
      // visibility, not display: the canvas keeps its size, so nothing is rebuilt on the way back
      style={hidden ? { visibility: "hidden" } : undefined}
      aria-hidden={hidden || undefined}
      inert={hidden}
    >
      {!covered && (
        <StillRoom
          // a not-found page stands on the overview's picture
          path={notFound ? "/" : pathname}
          mode={tier === "still" || fallback ? "still" : "backdrop"}
          withCard={withCard}
          fallback={fallback ? { message: FALLBACK_NOTES[fallback], onRetry: tryAgain } : undefined}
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
        <RoomErrorBoundary key={attempt} onFail={() => setFallback("error")}>
          <Scene software={tier === "software"} paused={hidden} />
        </RoomErrorBoundary>
      )}
      {/* One loader for the whole wait (code, fonts, shaders), so the ball
          never restarts mid-bounce. It veils the still under it lightly (the
          room shows through, coming to life), its words on a panel of their
          own so they read, and fades out once the room (or, as the quick
          view, its picture) is up. On a card's page it keeps to the part of
          the room the card leaves (.room-loader in globals.css). */}
      <div
        aria-hidden={!showLoader}
        inert={!showLoader}
        data-card={withCard ? "" : undefined}
        // the quick view's picture is already there under it: a short fade; the live room's reveal takes its time
        className={`room-loader ${tier === "still" || fallback ? "duration-300" : "duration-700"} ${showLoader ? "opacity-100" : "pointer-events-none opacity-0"}`}
      >
        <div className="room-loader-panel">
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
            {/* Navigation never waits on the 3D room: in the overview, every
                section; a card's page has its own links, and the bottom bar.
                (The links' look is set once, here: this is in the overview's
                HTML, and a page whose HTML outside its card passes ~12.8 KB
                has its card held back until the code runs.) */}
            {!withCard && (
              <nav className="mt-4 flex max-w-xs flex-wrap justify-center gap-x-4 gap-y-2 px-4 text-sm [&>a]:text-lily/75 [&>a]:underline [&>a]:decoration-lily/25 [&>a]:underline-offset-4 [&>a]:transition [&>a:hover]:text-lily">
                {quickLinks.map((l) => (
                  <Link key={l.href} href={l.href}>
                    {l.label}
                  </Link>
                ))}
              </nav>
            )}
            {tier === "software" && !fallback && <QuickViewButton onClick={toStill} className="mt-4" />}
          </BallLoader>
        </div>
      </div>
      {/* Drawn on the CPU, the live room is slow to move about: the quick
          view stays one click away in the overview, where the still keeps its
          way back here (an empty top corner; on a phone, clear of the sound
          switch in that corner: beside it, or upright, above the hint over the dock). */}
      {tier === "software" && !fallback && roomReady && pathname === "/" && (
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
      Switch to the picture view
    </button>
  );
}
