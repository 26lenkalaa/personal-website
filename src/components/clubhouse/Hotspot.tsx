"use client";

import { Html, useCursor } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useRouter } from "next/navigation";
import { useRef, useState, type ReactNode } from "react";
import { MathUtils, Vector3, type Group, type PointLight } from "three";
import { usePath } from "@/lib/usePath";

const target = new Vector3();

/**
 * One shared light that glides to whatever object is hovered, so hovering
 * visibly lights the object up without adding a light per object.
 */
const glow = { on: false, at: new Vector3() };

export function HoverGlow() {
  const ref = useRef<PointLight>(null);
  useFrame((_, dt) => {
    const l = ref.current;
    if (!l) return;
    l.position.lerp(glow.at, 1 - Math.exp(-dt * 10));
    l.intensity = MathUtils.damp(l.intensity, glow.on ? 3.2 : 0, 8, dt);
  });
  return <pointLight ref={ref} distance={3.2} decay={1.4} color="#fff4e2" intensity={0} />;
}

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

/** Wraps an object in the room so hovering lifts and lights it, and clicking zooms in on it. */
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
    if (live) {
      glow.on = true;
      // light from just in front of the label point
      glow.at.set(...labelPosition).setY(labelPosition[1] - 0.6).setZ(labelPosition[2] + 0.5);
      g.localToWorld(glow.at);
    }
  });

  const leave = () => {
    setHovered(false);
    glow.on = false;
  };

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
        <div
          className={`flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1 text-sm font-semibold shadow-lg transition duration-200 ${
            live ? "scale-100 bg-lily text-navy opacity-100" : "scale-95 bg-lily text-navy opacity-0"
          }`}
        >
          {live ? label : (tag ?? label)}
          {live && tag && <span className="font-medium text-navy/50">· {tag}</span>}
        </div>
      </Html>
    </group>
  );
}
