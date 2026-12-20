"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { BallLoader } from "@/components/SoccerBall";
import { markRoomReady, useRoomReady } from "@/lib/roomReady";
import { usePath } from "@/lib/usePath";
import { Component, useEffect, useState, type ReactNode } from "react";


// The loader overlay below covers the wait, so the dynamic import shows nothing itself.
const Scene = dynamic(() => import("./Scene"), { ssr: false, loading: () => null });

function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Shown instead of the room when the browser can't draw 3D, or drawing it failed. */
function NoWebGL({ message = "This browser can't show the 3D room, but everything is in the simple view." }: { message?: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="max-w-sm text-lily/80">{message}</p>
      <Link href="/simple" className="rounded-full bg-lily px-5 py-2.5 font-semibold text-navy">
        Open the simple view
      </Link>
    </div>
  );
}

/** If anything in the 3D room throws, show the simple-view way out instead of a blank page. */
class RoomErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    // Clear the loading overlay so it can't sit on top of this message.
    markRoomReady();
  }
  render() {
    return this.state.failed ? (
      <NoWebGL message="Something went wrong drawing the room. Everything is still in the simple view." />
    ) : (
      this.props.children
    );
  }
}

const quickLinks = [
  { href: "/projects", label: "Projects" },
  { href: "/resume", label: "Resume" },
  { href: "/simple", label: "Simple view" },
];

/** The 3D room, fixed behind every page (except the simple view). */
export function ClubhouseCanvas() {
  const pathname = usePath();
  const roomReady = useRoomReady();
  // If the room still isn't up after a while, say so and offer a way round it.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 12000);
    return () => clearTimeout(t);
  }, []);
  // Canvas textures draw text with the page fonts, so wait until they've loaded.
  const [ready, setReady] = useState<"wait" | "ok" | "no-webgl">("wait");
  useEffect(() => {
    let alive = true;
    document.fonts.ready.then(() => alive && setReady(hasWebGL() ? "ok" : "no-webgl"));
    return () => {
      alive = false;
    };
  }, []);

  if (pathname.startsWith("/simple")) return null;
  return (
    <div className="fixed inset-0 z-0">
      {ready === "ok" && (
        <RoomErrorBoundary>
          <Scene />
        </RoomErrorBoundary>
      )}
      {ready === "no-webgl" && <NoWebGL />}
      {/* One loader for the whole wait (fonts, 3D code, shaders), so the ball
          never restarts mid-bounce; it fades out once the room has drawn. */}
      {ready !== "no-webgl" && (
        <div
          aria-hidden={roomReady}
          inert={roomReady}
          className={`absolute inset-0 bg-night transition-opacity duration-700 ${
            roomReady ? "pointer-events-none opacity-0" : "opacity-100"
          }`}
        >
          <BallLoader label={slow ? "This is taking longer than usual…" : "Loading the room…"}>
            {/* navigation never waits on the 3D room */}
            <nav className="mt-4 flex gap-4 text-sm">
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
