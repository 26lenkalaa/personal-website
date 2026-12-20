"use client";

import { Html, useCursor } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Vector3, type Group } from "three";
import { usePath } from "@/lib/usePath";
import { useRoomReady } from "@/lib/roomReady";

const target = new Vector3();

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
  const [hovered, setHovered] = useState(false);
  const roomReady = useRoomReady();
  const active = pathname === href || pathname.startsWith(href + "/");
  const live = enabled && hovered && !active;
  useCursor(live);

  useFrame((_, dt) => {
    const g = ref.current;
    if (!g) return;
    const s = live ? 1.012 : 1;
    g.scale.lerp(target.set(s, s, s), 1 - Math.exp(-dt * 12));
  });

  const leave = () => setHovered(false);

  // Keep the same group structure whether or not it's enabled: if the tree
  // changed shape, React would reuse a child's group (and its position) here.
  return (
    <group position={position} rotation={rotation}>
      <group
        ref={ref}
        onPointerOver={
          enabled
            ? (e: ThreeEvent<PointerEvent>) => {
                e.stopPropagation();
                setHovered(true);
              }
            : undefined
        }
        onPointerOut={enabled ? leave : undefined}
        onClick={
          enabled
            ? (e: ThreeEvent<MouseEvent>) => {
                e.stopPropagation();
                leave();
                if (!active) router.push(href);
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
            className={`flex flex-col items-center whitespace-nowrap text-lily transition duration-300 [text-shadow:0_2px_10px_rgba(7,11,26,0.95)] ${
              live ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0"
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
