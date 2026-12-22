"use client";

import dynamic from "next/dynamic";
import { TYPE } from "./looks";
import Link from "next/link";
import { BallLoader } from "@/components/SoccerBall";
import { force3DRoom, remember3DRoom, setSoftwareRenderer } from "@/lib/renderTier";
import { markRoomReady, resetRoomReady, useRoomReady } from "@/lib/roomReady";
import { StillRoom } from "./StillRoom";
import { usePath } from "@/lib/usePath";
import { Component, useEffect, useState, type ReactNode } from "react";


// The loader overlay below covers the wait, so the dynamic import shows nothing itself.
// A dropped request for the room's code is retried once before giving up.
const Scene = dynamic(
  () => import("./Scene").catch(() => new Promise((resolve) => setTimeout(resolve, 1200)).then(() => import("./Scene"))),
  { ssr: false, loading: () => null },
);

/** "none" if the browser can't draw 3D; "software" if it draws it without a GPU. */
function webGLSupport(): "none" | "software" | "gpu" {
  try {
    const gl = document.createElement("canvas").getContext("webgl2") ?? document.createElement("canvas").getContext("webgl");
    if (!gl) return "none";
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext(); // free the probe's context
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer) ? "software" : "gpu";
  } catch {
    return "none";
  }
}

/**
 * The room's textures letter in Archivo and Inter (and its labels use the
 * marker face). Only the fonts the first screen needs are preloaded, so load
 * these explicitly before drawing; a font that fails to load just falls back.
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

/** The 3D room, fixed behind every page (except the simple view). */
export function ClubhouseCanvas() {
  const pathname = usePath();
  const roomReady = useRoomReady();
  useEffect(() => {
    if (!roomReady) return;
    try {
      sessionStorage.removeItem(RELOADED);
    } catch {
      // storage blocked: nothing to clear
    }
  }, [roomReady]);
  // If the room still isn't up after a while, say so and offer a way round it.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 12000);
    return () => clearTimeout(t);
  }, []);
  // Canvas textures draw text with the page fonts, so wait until they've loaded.
  // Without a GPU (software WebGL) or without WebGL, the room is a pre-rendered
  // still ("still"), unless the visitor or a test asked for the live room.
  const [ready, setReady] = useState<"wait" | "gpu" | "software" | "no-webgl" | "still">("wait");
  const [canLoad3D, setCanLoad3D] = useState(false);
  useEffect(() => {
    let alive = true;
    loadRoomFonts().then(() => {
      if (!alive) return;
      const support = webGLSupport();
      setSoftwareRenderer(support === "software");
      setCanLoad3D(support === "software");
      if (support === "gpu" || (support === "software" && force3DRoom())) setReady(support);
      else setReady("still");
    });
    return () => {
      alive = false;
    };
  }, []);

  if (pathname.startsWith("/simple")) return null;
  return (
    <div data-room className="fixed inset-0 z-0">
      {(ready === "gpu" || ready === "software") && (
        <RoomErrorBoundary>
          <Scene software={ready === "software"} />
        </RoomErrorBoundary>
      )}
      {ready === "no-webgl" && <NoWebGL />}
      {ready === "still" && (
        <StillRoom
          onLoad3D={
            canLoad3D
              ? () => {
                  remember3DRoom();
                  resetRoomReady(); // the loader shows again until the room has drawn
                  setReady("software");
                }
              : undefined
          }
        />
      )}
      {/* One loader for the whole wait (fonts, 3D code, shaders), so the ball
          never restarts mid-bounce; it fades out once the room has drawn. */}
      {ready !== "no-webgl" && ready !== "still" && (
        <div
          aria-hidden={roomReady}
          inert={roomReady}
          className={`absolute inset-0 bg-night transition-opacity duration-700 ${
            roomReady ? "pointer-events-none opacity-0" : "opacity-100"
          }`}
        >
          <BallLoader label={slow ? "This is taking longer than usual…" : "Loading the room…"}>
            {/* navigation never waits on the 3D room */}
            <nav className="mt-4 flex max-w-xs flex-wrap justify-center gap-x-4 gap-y-2 px-4 text-sm">
              {quickLinks.map((l) => (
                <Link key={l.href} href={l.href} className="text-lily/70 underline decoration-lily/25 underline-offset-4 transition hover:text-lily">
                  {l.label}
                </Link>
              ))}
            </nav>
          </BallLoader>
        </div>
      )}
    </div>
  );
}
