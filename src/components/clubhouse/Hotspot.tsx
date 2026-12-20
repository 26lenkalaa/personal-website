"use client";

import { Html, useCursor } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Vector3, type Group } from "three";
import { usePath } from "@/lib/usePath";

const target = new Vector3();

type Props = {
  href: string;
  label: string;
  /** Short name of what it opens, shown next to the label on hover. */
  tag?: string;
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
  tag,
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
      {/* Always mounted and faded with CSS: mounting and unmounting these on
          hover makes React warn about racing root unmounts. */}
      <Html position={labelPosition} center zIndexRange={[15, 10]} style={{ pointerEvents: "none" }}>
        {/* A handwritten note with a hand-drawn arrow down to the object. */}
        <div
          className={`flex flex-col items-center whitespace-nowrap text-lily transition duration-300 [text-shadow:0_2px_10px_rgba(7,11,26,0.95)] ${
            live ? "translate-y-0 opacity-100" : "-translate-y-1 opacity-0"
          }`}
        >
          <span className="rounded-xl bg-navy-deep/75 px-3 py-1.5 font-marker text-[22px] uppercase leading-none tracking-wide backdrop-blur-sm">{label}</span>
          {tag && <span className="mt-1.5 rounded-full bg-navy-deep/60 px-2 py-0.5 text-[11px] font-bold uppercase tracking-[0.25em] text-lily">{tag}</span>}
          <svg viewBox="0 0 60 50" className="mt-1 h-9 w-11" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
            <path d="M8 6 C 30 4, 44 16, 42 40" />
            <path d="M34 33 L42 42 L49 32" />
          </svg>
        </div>
      </Html>
    </group>
  );
}
