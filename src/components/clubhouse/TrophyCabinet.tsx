"use client";

import { usePath } from "@/lib/usePath";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, DoubleSide, Vector2, type Group } from "three";
import { projects } from "@/content/projects";
import { springOut, prefersReducedMotion, C, smooth, useEased, useGlowTexture, useIsAt, useWoodTexture } from "./helpers";
import { Hotspot } from "./Hotspot";
import { Sign } from "./Sign";
import { ROOM } from "./Room";

const W = 1.5;
const H = 2.2;
const D = 0.5;
// All the trophies stand in one evenly spaced row on a single shelf.
const SHELF_Y = 1.2;
// Spacing (and size) shrink to fit when more projects are added, so a fifth or
// sixth trophy still fits on the shelf without crowding.
const SPACING = Math.min(0.32, (W - 0.2) / projects.length);
const SIZE = 0.9 * Math.min(1, SPACING / 0.32);
const slotX = (i: number) => (i - (projects.length - 1) / 2) * SPACING;
const SLOTS = projects.map((_, i) => slotX(i));
// For see-through or decorative parts that shouldn't catch clicks.
const noHit = () => null;

export const CABINET_X = 3.75;

function Cup({ scale = 1 }: { scale?: number }) {
  const profile = useMemo(
    () =>
      [
        [0, 0], [0.075, 0], [0.075, 0.035], [0.05, 0.045], [0.05, 0.065],
        [0.016, 0.085], [0.014, 0.17], [0.03, 0.19], [0.085, 0.24],
        [0.1, 0.33], [0.094, 0.335], [0.02, 0.3], [0, 0.3],
      ].map(([x, y]) => new Vector2(x, y)),
    [],
  );
  return (
    <group scale={scale}>
      <mesh castShadow>
        <latheGeometry args={[profile, 40]} />
        <meshStandardMaterial color={C.gold} metalness={1} roughness={0.32} envMapIntensity={2.2} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.1, 0.27, 0]} rotation-z={s * -0.25}>
          <torusGeometry args={[0.04, 0.008, 8, 20, Math.PI]} />
          <meshStandardMaterial color={C.gold} metalness={1} roughness={0.32} envMapIntensity={2.2} />
        </mesh>
      ))}
      <mesh position={[0, -0.02, 0]}>
        <boxGeometry args={[0.17, 0.04, 0.17]} />
        <meshStandardMaterial color={C.navyDeep} roughness={0.4} />
      </mesh>
    </group>
  );
}

/** One project's trophy. Clickable from anywhere: it opens that project and lifts out. */
function Trophy({ index, slug }: { index: number; slug: string }) {
  const pathname = usePath();
  const selected = pathname === `/projects/${slug}`;
  const t = useEased(selected, 3);
  const ref = useRef<Group>(null);
  const spin = useRef(0);

  const home: [number, number, number] = [slotX(index), SHELF_Y, 0];
  const out: [number, number, number] = [0, 1.2, D / 2 + 0.55];

  useFrame((state, dt) => {
    const g = ref.current;
    if (!g) return;
    const k = springOut(t.current);
    // With reduced motion the trophy comes forward but doesn't bob or spin.
    const still = prefersReducedMotion();
    // Positions are relative to the trophy's own shelf spot (the hotspot sits there).
    g.position.set(
      (out[0] - home[0]) * k,
      (out[1] - home[1]) * k + Math.sin(k * Math.PI) * 0.25 + (still ? 0 : Math.sin(state.clock.elapsedTime * 1.5) * 0.02 * k),
      (out[2] - home[2]) * k,
    );
    spin.current = selected && !still ? spin.current + dt * 0.8 : spin.current * (1 - Math.min(dt * 3, 1));
    g.rotation.y = spin.current;
    g.scale.setScalar(SIZE + k * 0.5);
  });

  return (
    <Hotspot
      href={`/projects/${slug}`}
      label={projects[index].title}
      // anchored at this trophy's spot, so its label and arrow sit right above it
      position={home}
      labelPosition={[0, 0.62, 0.05]}
    >
      <group ref={ref}>
        <Cup />
        {/* invisible, generous click target: the cup itself is thin and hard to hit */}
        <mesh position={[0, 0.18, 0]}>
          <boxGeometry args={[0.3, 0.46, 0.3]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      </group>
    </Hotspot>
  );
}

/** Glass doors that swing open while you're looking at projects. */
function Door({ side }: { side: -1 | 1 }) {
  const open = useEased(useIsAt("/projects"), 3);
  const ref = useRef<Group>(null);
  useFrame(() => {
    if (ref.current) ref.current.rotation.y = side * smooth(open.current) * 1.9;
  });
  const dw = W / 2 - 0.05;
  return (
    <group ref={ref} position={[(side * W) / 2 - side * 0.035, 1.3, D / 2 - 0.01]}>
      <group position={[-side * (dw / 2), 0, 0]}>
        <mesh raycast={noHit}>
          <planeGeometry args={[dw, 1.75]} />
          <meshStandardMaterial color="#d8e6ff" transparent opacity={0.1} roughness={0} metalness={0.3} />
        </mesh>
        {/* door frame */}
        {[-1, 1].map((s) => (
          <mesh key={s} position={[0, (s * 1.75) / 2, 0]} raycast={noHit}>
            <boxGeometry args={[dw, 0.02, 0.02]} />
            <meshStandardMaterial color={C.steel} metalness={1} roughness={0.3} />
          </mesh>
        ))}
        <mesh position={[(side * -dw) / 2 + side * -0.0, 0, 0]} raycast={noHit}>
          <boxGeometry args={[0.02, 1.75, 0.02]} />
          <meshStandardMaterial color={C.steel} metalness={1} roughness={0.3} />
        </mesh>
      </group>
    </group>
  );
}

export function TrophyCabinet() {
  const walnut = useWoodTexture("#5a3b24", [1, 1.5], 21);
  const glow = useGlowTexture();
  return (
    <Hotspot
      href="/projects"
      label="the trophy cabinet"
     
      position={[CABINET_X, 0, ROOM.BACK + D / 2 + 0.06]}
      labelPosition={[0, H + 0.3, 0.4]}
    >
      {/* Carcass */}
      <mesh position={[0, H / 2, -D / 2 + 0.02]} receiveShadow>
        <boxGeometry args={[W, H, 0.04]} />
        <meshStandardMaterial color="#0e1838" roughness={0.95} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * W) / 2, H / 2, 0]} castShadow>
          <boxGeometry args={[0.07, H, D]} />
          <meshStandardMaterial map={walnut} roughness={0.4} />
        </mesh>
      ))}
      <mesh position={[0, H, 0]} castShadow>
        <boxGeometry args={[W + 0.08, 0.08, D + 0.04]} />
        <meshStandardMaterial map={walnut} roughness={0.4} />
      </mesh>
      <mesh position={[0, 0.2, 0]} castShadow>
        <boxGeometry args={[W, 0.4, D]} />
        <meshStandardMaterial map={walnut} roughness={0.4} />
      </mesh>
      <mesh position={[0, SHELF_Y - 0.015, 0]}>
        <boxGeometry args={[W - 0.08, 0.025, D - 0.06]} />
        <meshStandardMaterial color="#dfe8f5" transparent opacity={0.4} roughness={0.05} />
      </mesh>
      <mesh position={[0, H - 0.06, D / 2 - 0.08]}>
        <boxGeometry args={[W - 0.12, 0.012, 0.02]} />
        <meshBasicMaterial color={[1.1, 1.05, 0.9]} toneMapped={false} />
      </mesh>
      <pointLight position={[0, H - 0.3, 0.15]} intensity={2.5} distance={3} color="#ffe7bd" />
      {/* warm light falling on each trophy */}
      {SLOTS.map((x) => (
        <mesh key={x} position={[x, (H + SHELF_Y) / 2 - 0.05, 0]} raycast={noHit}>
          <coneGeometry args={[0.15 * Math.min(1, SPACING / 0.32), H - SHELF_Y - 0.1, 24, 1, true]} />
          <meshBasicMaterial map={glow} color="#ffd9a0" transparent opacity={0.05} blending={AdditiveBlending} depthWrite={false} side={DoubleSide} />
        </mesh>
      ))}
      {/* brass plaques under each slot */}
      {SLOTS.map((x) => (
        <mesh key={x} position={[x, SHELF_Y - 0.04, D / 2 - 0.04]}>
          <boxGeometry args={[0.13, 0.03, 0.005]} />
          <meshStandardMaterial color={C.gold} metalness={1} roughness={0.35} />
        </mesh>
      ))}
      <Sign text="PROJECTS" width={1.16} height={0.22} position={[0, H + 0.16, D / 2 - 0.06]} />
      <Door side={-1} />
      <Door side={1} />

      {projects.map((p, i) => (
        <Trophy key={p.slug} index={i} slug={p.slug} />
      ))}
    </Hotspot>
  );
}
