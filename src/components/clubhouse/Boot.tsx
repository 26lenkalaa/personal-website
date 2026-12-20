"use client";

import { RoundedBox } from "@react-three/drei";
import { C } from "./helpers";

export type BootStyle = { upper: string; accent: string; sole: string; pose: "neat" | "angled" | "tipped" | "apart" };

/** One football boot: sole with studs, upper, laces and a heel tab. Toe faces +z. */
export function Boot({ style, gold = false }: { style: BootStyle; gold?: boolean }) {
  // The Golden Boot trophy: the same boot, all in polished gold.
  const m = (color: string, roughness: number) =>
    gold ? <meshStandardMaterial color={C.gold} metalness={1} roughness={0.28} envMapIntensity={2.2} /> : <meshStandardMaterial color={color} roughness={roughness} />;
  return (
    <group>
      <RoundedBox args={[0.092, 0.018, 0.27]} radius={0.008} position={[0, 0.009, 0]} castShadow>
        {m(style.sole, 0.5)}
      </RoundedBox>
      {[-0.09, -0.03, 0.04, 0.1].map((z) =>
        [-0.026, 0.026].map((x) => (
          <mesh key={`${x}${z}`} position={[x, -0.004, z]}>
            <cylinderGeometry args={[0.007, 0.006, 0.01, 8]} />
            {m(style.sole, 0.5)}
          </mesh>
        )),
      )}
      <RoundedBox args={[0.088, 0.062, 0.24]} radius={0.028} smoothness={4} position={[0, 0.045, -0.01]} castShadow>
        {m(style.upper, 0.32)}
      </RoundedBox>
      {/* laces */}
      {[0.0, 0.025, 0.05].map((z) => (
        <mesh key={z} position={[0, 0.077, z - 0.02]}>
          <boxGeometry args={[0.05, 0.004, 0.008]} />
          {m(style.accent, 0.6)}
        </mesh>
      ))}
      {/* heel tab and side stripe */}
      <mesh position={[0, 0.06, -0.127]}>
        <boxGeometry args={[0.03, 0.05, 0.006]} />
        {m(style.accent, 0.5)}
      </mesh>
      {[-1, 1].map((sd) => (
        <mesh key={sd} position={[sd * 0.0445, 0.04, 0]} rotation-y={(sd * Math.PI) / 2}>
          <planeGeometry args={[0.16, 0.012]} />
          {m(style.accent, 0.5)}
        </mesh>
      ))}
    </group>
  );
}
