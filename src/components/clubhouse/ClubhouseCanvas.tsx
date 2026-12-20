"use client";

import dynamic from "next/dynamic";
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

/** The 3D room, fixed behind every page. */
export function ClubhouseCanvas() {
  // Canvas textures draw text with the page fonts, so wait until they've loaded.
  const [fontsReady, setFontsReady] = useState(false);
  useEffect(() => {
    let alive = true;
    document.fonts.ready.then(() => alive && setFontsReady(true));
    return () => {
      alive = false;
    };
  }, []);

  return <div className="fixed inset-0 z-0">{fontsReady ? <Scene /> : <Loader />}</div>;
}
