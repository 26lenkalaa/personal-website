"use client";

import { usePathname } from "next/navigation";
import { useMemo } from "react";
import { Vector2 } from "three";
import { projects } from "@/content/projects";
import { C } from "./helpers";
import { Hotspot } from "./Hotspot";

const W = 2.2;
const H = 2.2;
const D = 0.5;
const SHELVES = [0.95, 1.6]; // shelf heights that hold trophies
const PER_SHELF = 3;

function Trophy({ scale = 1 }: { scale?: number }) {
  const profile = useMemo(
    () =>
      [
        [0, 0],
        [0.075, 0],
        [0.075, 0.035],
        [0.05, 0.045],
        [0.05, 0.065],
        [0.016, 0.085],
        [0.014, 0.17],
        [0.03, 0.19],
        [0.085, 0.24],
        [0.1, 0.33],
        [0.094, 0.335],
        [0.02, 0.3],
        [0, 0.3],
      ].map(([x, y]) => new Vector2(x, y)),
    [],
  );
  return (
    <group scale={scale}>
      <mesh castShadow>
        <latheGeometry args={[profile, 40]} />
        <meshStandardMaterial color={C.gold} metalness={1} roughness={0.22} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[s * 0.1, 0.27, 0]} rotation-z={s * -0.25}>
          <torusGeometry args={[0.04, 0.008, 8, 20, Math.PI]} />
          <meshStandardMaterial color={C.gold} metalness={1} roughness={0.22} />
        </mesh>
      ))}
      <mesh position={[0, -0.02, 0]}>
        <boxGeometry args={[0.17, 0.04, 0.17]} />
        <meshStandardMaterial color="#141414" roughness={0.4} />
      </mesh>
    </group>
  );
}

export function TrophyCabinet() {
  const pathname = usePathname();
  const inCabinet = pathname.startsWith("/projects");

  return (
    <Hotspot
      href="/projects"
      label="Trophy cabinet"
      sub="Projects"
      position={[3.4, 0, -5 + D / 2]}
      labelPosition={[0, H + 0.35, 0.4]}
    >
      {/* Frame */}
      <mesh position={[0, H / 2, -D / 2 + 0.02]} receiveShadow>
        <boxGeometry args={[W, H, 0.04]} />
        <meshStandardMaterial color="#1a120c" roughness={0.8} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * W) / 2, H / 2, 0]} castShadow>
          <boxGeometry args={[0.07, H, D]} />
          <meshStandardMaterial color={C.woodDark} roughness={0.55} />
        </mesh>
      ))}
      <mesh position={[0, H, 0]} castShadow>
        <boxGeometry args={[W + 0.1, 0.08, D + 0.04]} />
        <meshStandardMaterial color={C.woodDark} roughness={0.55} />
      </mesh>
      <mesh position={[0, 0.2, 0]} castShadow>
        <boxGeometry args={[W, 0.4, D]} />
        <meshStandardMaterial color={C.woodDark} roughness={0.55} />
      </mesh>
      {SHELVES.map((y) => (
        <mesh key={y} position={[0, y - 0.015, 0]}>
          <boxGeometry args={[W - 0.08, 0.03, D - 0.06]} />
          <meshStandardMaterial color="#d8e4ea" transparent opacity={0.35} roughness={0.05} />
        </mesh>
      ))}
      {/* LED strip and glow */}
      <mesh position={[0, H - 0.06, D / 2 - 0.08]}>
        <boxGeometry args={[W - 0.12, 0.015, 0.02]} />
        <meshBasicMaterial color={[3, 2.6, 1.9]} toneMapped={false} />
      </mesh>
      <pointLight position={[0, H - 0.25, 0.1]} intensity={2.5} distance={3} color="#ffd9a0" />
      {/* Glass front */}
      <mesh position={[0, 1.3, D / 2 - 0.01]}>
        <planeGeometry args={[W - 0.08, 1.8]} />
        <meshStandardMaterial color="#cfe3ff" transparent opacity={0.08} roughness={0} metalness={0.2} />
      </mesh>

      {/* One trophy per project; each opens its project once you're at the cabinet */}
      {projects.map((p, i) => {
        const shelf = Math.floor(i / PER_SHELF) % SHELVES.length;
        const slot = i % PER_SHELF;
        const x = (slot - (PER_SHELF - 1) / 2) * 0.62;
        return (
          <Hotspot
            key={p.slug}
            href={`/projects/${p.slug}`}
            label={p.title}
            sub={p.year}
            enabled={inCabinet}
            position={[x, SHELVES[shelf], 0]}
            labelPosition={[0, 0.5, 0.3]}
          >
            <Trophy scale={1.15 - (i % 3) * 0.12} />
          </Hotspot>
        );
      })}
    </Hotspot>
  );
}
