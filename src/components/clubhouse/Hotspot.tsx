"use client";

import { Html, useCursor } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useRouter } from "next/navigation";
import { useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { Vector3, type Group } from "three";
import { usePath } from "@/lib/usePath";
import { playCue } from "@/lib/sound";
import { useRoomReady } from "@/lib/roomReady";
import { stationFor } from "@/content/stations";
import { ROOM, TUNNEL } from "./Room";
import { ignoreClick, noteClickMove } from "./CameraRig";

const target = new Vector3();

/**
 * Whether the pointer reached this object through the back wall. Only objects
 * that react to the pointer are tested against it, so walls never block it:
 * the plain wall beside the tunnel's door found the corridor behind it, and
 * labelled and opened Contact. From inside the room, anything behind the back
 * wall can only be seen through the tunnel's opening.
 */
function throughWall(e: ThreeEvent<PointerEvent | MouseEvent>) {
  const from = e.ray.origin;
  const hit = e.point;
  if (from.z <= ROOM.BACK || hit.z >= ROOM.BACK - 0.01) return false;
  const t = (ROOM.BACK - from.z) / (hit.z - from.z);
  const x = from.x + (hit.x - from.x) * t;
  const y = from.y + (hit.y - from.y) * t;
  // (the opening, its frame, and the strip of wall up to the CONTACT sign)
  return Math.abs(x - TUNNEL.x) > TUNNEL.width / 2 + 0.08 || y > TUNNEL.height + 0.2 || y < 0;
}

/**
 * Whether the visitor is using the keyboard right now. Hover labels are a
 * pointer's affordance: once a key is pressed they hide (a label left under a
 * resting mouse otherwise sat over the room through a whole keyboard walk),
 * and they come back as soon as the mouse moves again.
 */
let keyboard = false;
const keyboardListeners = new Set<() => void>();
function setKeyboard(on: boolean) {
  if (keyboard === on) return;
  keyboard = on;
  keyboardListeners.forEach((l) => l());
}
const onKeyDown = () => setKeyboard(true);
const onPointerMove = (e: PointerEvent) => {
  if (e.pointerType !== "touch") setKeyboard(false);
};
function subscribeKeyboard(onChange: () => void) {
  if (keyboardListeners.size === 0) {
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("pointermove", onPointerMove, true);
  }
  keyboardListeners.add(onChange);
  return () => {
    keyboardListeners.delete(onChange);
    if (keyboardListeners.size === 0) {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("pointermove", onPointerMove, true);
    }
  };
}
const useKeyboard = () => useSyncExternalStore(subscribeKeyboard, () => keyboard, () => false);

type Props = {
  href: string;
  label: string;
  labelPosition: [number, number, number];
  position?: [number, number, number];
  rotation?: [number, number, number];
  /** When false the children are inert and clicks fall through to a parent hotspot. */
  enabled?: boolean;
  children: ReactNode;
};

/** Wraps an object in the room so hovering lifts it slightly, and clicking zooms in on it. */
export function Hotspot({
  href,
  label,
  labelPosition,
  position,
  rotation,
  enabled = true,
  children,
}: Props) {
  const router = useRouter();
  const pathname = usePath();
  const ref = useRef<Group>(null);
  // The page the pointer came onto this object on. A hover only counts on that
  // page: the camera moves on navigation while the pointer stays put, so the
  // object under it changes without a pointer event to say so (a label left
  // on from the room showed over the tunnel walls in the Contact view).
  const [hoveredOn, setHoveredOn] = useState<string | null>(null);
  const hovered = hoveredOn === pathname;
  const roomReady = useRoomReady();
  const usingKeyboard = useKeyboard();
  const active = pathname === href || pathname.startsWith(href + "/");
  const live = enabled && hovered && !active;
  useCursor(live);
  // Labels only for what can be picked from here: anything in the room's
  // overview, or, zoomed in on a spot, only that spot's own items (a trophy in
  // the cabinet, a clipping on the board), never the other stations behind.
  const station = stationFor(pathname);
  const pickable = !station || href.startsWith(station.href + "/");
  const showLabel = live && pickable && !usingKeyboard;

  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const s = live ? 1.012 : 1;
    g.scale.lerp(target.set(s, s, s), 1 - Math.exp(-dt * 12));
  });

  const enter = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    const seen = !throughWall(e);
    if (seen && hoveredOn !== pathname) setHoveredOn(pathname);
    else if (!seen && hoveredOn !== null) setHoveredOn(null);
  };
  const leave = () => setHoveredOn(null);

  // Keep the same group structure whether or not it's enabled: if the tree
  // changed shape, React would reuse a child's group (and its position) here.
  return (
    <group position={position} rotation={rotation}>
      <group
        ref={ref}
        onPointerOver={
          enabled
            ? (e: ThreeEvent<PointerEvent>) => {
                enter(e);
                // fetch the page while the pointer is on its way to clicking
                if (!active && !throughWall(e)) router.prefetch(href);
              }
            : undefined
        }
        // After a navigation the object may still be under a resting pointer;
        // the next movement over it counts as hovering again.
        onPointerMove={enabled ? enter : undefined}
        onPointerOut={enabled ? leave : undefined}
        onClick={
          enabled
            ? (e: ThreeEvent<MouseEvent>) => {
                e.stopPropagation();
                if (throughWall(e)) return;
                // a second click while the camera is still on its way here
                if (ignoreClick(href, e.nativeEvent)) return;
                leave();
                if (!active) {
                  playCue("open");
                  noteClickMove(href, e.nativeEvent);
                  router.push(href);
                }
              }
            : undefined
        }
      >
        {children}
      </group>
      {/* Mounted once the room is ready, then kept and faded with CSS. Labels
          created during start-up could be wiped by a racing root unmount (the
          locker's never showed), and toggling them on hover races the same way. */}
      {roomReady && (
        <Html
          position={labelPosition}
          center
          zIndexRange={[15, 10]}
          style={{ pointerEvents: "none" }}
        >
          {/* A handwritten note with a hand-drawn arrow down to the object. */}
          <div
            aria-hidden
            data-label-shown={showLabel || undefined}
            // hidden, not just transparent, once faded: the blurred backing costs a little even unseen
            className={`flex flex-col items-center whitespace-nowrap text-lily transition-[opacity,translate,visibility] duration-300 [text-shadow:0_2px_10px_rgba(7,11,26,0.95)] ${
              showLabel ? "visible translate-y-0 opacity-100" : "invisible -translate-y-1 opacity-0"
            }`}
          >
            <span className="rounded-lg bg-navy-deep/75 px-2.5 py-1 font-marker text-[17px] uppercase leading-none tracking-wide backdrop-blur-sm">
              {label}
            </span>
            {/* points straight down at the object, with a slight hand-drawn wobble */}
            <svg
              viewBox="0 0 40 50"
              className="mt-0.5 h-7 w-6"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden
            >
              <path d="M20 4 C 23 16, 17 28, 20 42" />
              <path d="M13 35 L20 44 L27 35" />
            </svg>
          </div>
        </Html>
      )}
    </group>
  );
}
