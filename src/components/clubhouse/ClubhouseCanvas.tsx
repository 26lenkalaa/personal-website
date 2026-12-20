"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { usePath } from "@/lib/usePath";
import { useEffect, useState } from "react";

function Loader() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-6">
      <div
        className="h-10 w-10 rounded-full bg-lily"
        style={{ animation: "bounce-ball 0.7s ease-in-out infinite" }}
      />
      <p className="text-sm text-lily/60">Loading the room…</p>
    </div>
  );
}

const Scene = dynamic(() => import("./Scene"), { ssr: false, loading: Loader });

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
      {ready === "ok" ? <Scene /> : ready === "no-webgl" ? <NoWebGL /> : <Loader />}
    </div>
  );
}
