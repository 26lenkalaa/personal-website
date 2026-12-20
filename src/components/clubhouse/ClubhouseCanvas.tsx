"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { BallLoader } from "@/components/SoccerBall";
import { useRoomReady } from "@/lib/roomReady";
import { usePath } from "@/lib/usePath";
import { useEffect, useState } from "react";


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

/** Shown instead of the room when the browser can't draw 3D. */
function NoWebGL() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="max-w-sm text-lily/80">
        This browser can&apos;t show the 3D room, but everything is in the simple view.
      </p>
      <Link href="/simple" className="rounded-full bg-lily px-5 py-2.5 font-semibold text-navy">
        Open the simple view
      </Link>
    </div>
  );
}

/** The 3D room, fixed behind every page (except the simple view). */
export function ClubhouseCanvas() {
  const pathname = usePath();
  const roomReady = useRoomReady();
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
      {ready === "ok" && <Scene />}
      {ready === "no-webgl" && <NoWebGL />}
      {/* One loader for the whole wait (fonts, 3D code, shaders), so the ball
          never restarts mid-bounce; it fades out once the room has drawn. */}
      {ready !== "no-webgl" && (
        <div
          className={`absolute inset-0 bg-night transition-opacity duration-700 ${
            roomReady ? "pointer-events-none opacity-0" : "opacity-100"
          }`}
        >
          <BallLoader />
        </div>
      )}
    </div>
  );
}
