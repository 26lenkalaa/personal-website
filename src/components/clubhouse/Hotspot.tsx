"use client";

import { Html, useCursor } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { usePathname, useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { Vector3, type Group } from "three";

const target = new Vector3();

type Props = {
  href: string;
  label: string;
  sub?: string;
  labelPosition: [number, number, number];
  position?: [number, number, number];
  rotation?: [number, number, number];
  /** When false the children are inert and clicks fall through to a parent hotspot. */
  enabled?: boolean;
  children: ReactNode;
};

/** Wraps an object in the room so hovering lifts it and clicking opens its page. */
export function Hotspot({
  href,
  label,
  sub,
  labelPosition,
  position,
  rotation,
  enabled = true,
  children,
}: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const ref = useRef<Group>(null);
  const [hovered, setHovered] = useState(false);
  const active = pathname === href || pathname.startsWith(href + "/");
  const live = enabled && hovered && !active;
  useCursor(live);

  useFrame((_, dt) => {
    if (!ref.current) return;
    const s = live ? 1.03 : 1;
    ref.current.scale.lerp(target.set(s, s, s), 1 - Math.exp(-dt * 12));
  });

  if (!enabled) {
    return (
      <group position={position} rotation={rotation}>
        {children}
      </group>
    );
  }

  return (
    <group position={position} rotation={rotation}>
      <group
        ref={ref}
        onPointerOver={(e: ThreeEvent<PointerEvent>) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
        onClick={(e: ThreeEvent<MouseEvent>) => {
          e.stopPropagation();
          if (!active) router.push(href);
        }}
      >
        {children}
      </group>
      {live && (
        <Html position={labelPosition} center zIndexRange={[15, 10]} style={{ pointerEvents: "none" }}>
          <div className="whitespace-nowrap rounded-full bg-chalk px-4 py-1.5 text-ink shadow-xl">
            <span className="font-display text-base uppercase tracking-wide">{label}</span>
            {sub && (
              <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.2em] text-kit">
                {sub}
              </span>
            )}
          </div>
        </Html>
      )}
    </group>
  );
}
