"use client";

import { usePath } from "@/lib/usePath";
import { Html, useCursor } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Vector3, type Group } from "three";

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

/** Wraps an object in the room so hovering lifts it and clicking zooms in on it. */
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
  const active = pathname === href || pathname.startsWith(href + "/");
  const live = enabled && hovered && !active;
  useCursor(live);

  useFrame((_, dt) => {
    if (!ref.current) return;
    const s = live ? 1.025 : 1;
    ref.current.scale.lerp(target.set(s, s, s), 1 - Math.exp(-dt * 12));
  });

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
        onPointerOut={enabled ? () => setHovered(false) : undefined}
        onClick={
          enabled
            ? (e: ThreeEvent<MouseEvent>) => {
                e.stopPropagation();
                if (!active) router.push(href);
              }
            : undefined
        }
      >
        {children}
      </group>
      {live && (
        <Html position={labelPosition} center zIndexRange={[15, 10]} style={{ pointerEvents: "none" }}>
          <div className="whitespace-nowrap rounded-full bg-lily px-3.5 py-1.5 text-sm font-semibold text-navy shadow-lg">
            {label}
          </div>
        </Html>
      )}
    </group>
  );
}
