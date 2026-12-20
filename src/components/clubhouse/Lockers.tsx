"use client";

import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { site } from "@/content/site";
import { C, display, smooth, useCanvasTexture, useEased, useIsAt } from "./helpers";
import { Hotspot } from "./Hotspot";
import { ROOM } from "./Room";
import { Shirt } from "./Shirt";

const N = 6;
const LW = 0.92;
const LH = 2.2;
const LD = 0.5;
const GAP = 0.02;
const MINE = 2;
const NUMBERS = [1, 5, site.number, 7, 17, 23];
export const LOCKERS_X = -0.75;
export const lockerX = (i: number) => (i - (N - 1) / 2) * (LW + GAP);

function Nameplate({ number, mine }: { number: number; mine: boolean }) {
  const tex = useCanvasTexture(256, 96, (ctx, w, h) => {
    ctx.fillStyle = mine ? C.lily : "#dfe4ec";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = C.navy;
    ctx.font = display(58);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(number), w / 2, h / 2 + 3);
  });
  return (
    <mesh position={[0, LH - 0.09, LD / 2 + 0.012]}>
      <planeGeometry args={[0.32, 0.12]} />
      <meshStandardMaterial map={tex} roughness={0.5} />
    </mesh>
  );
}

function Boots({ x }: { x: number }) {
  return (
    <group position={[x, 0.05, LD / 2 + 0.22]}>
      {[-0.07, 0.07].map((bx) => (
        <RoundedBox key={bx} args={[0.09, 0.08, 0.26]} radius={0.03} position={[bx, 0, 0]} castShadow>
          <meshStandardMaterial color={bx < 0 ? "#0b0f1a" : "#0b0f1a"} roughness={0.35} />
        </RoundedBox>
      ))}
    </group>
  );
}

/** My shirt: hangs in the locker, then comes out to meet you on the About page. */
function MyShirt() {
  const at = useIsAt("/about");
  const t = useEased(at, 2.6);
  const ref = useRef<Group>(null);
  const spin = useRef(0);

  useFrame((state, dt) => {
    const g = ref.current;
    if (!g) return;
    const k = smooth(t.current);
    // hanging spot -> floating in front of the locker
    g.position.set(0, 1.38 + k * 0.12 + Math.sin(state.clock.elapsedTime * 1.6) * 0.015 * k, -LD / 2 + 0.14 + k * 0.8);
    spin.current = at ? spin.current + dt * 0.6 : spin.current * (1 - Math.min(dt * 3, 1));
    g.rotation.y = spin.current * k;
    g.scale.setScalar(1 + k * 0.1);
  });

  return (
    <group ref={ref}>
      <Shirt number={site.number} name={site.name.split(" ").slice(-1)[0]} />
    </group>
  );
}

function Locker({ index }: { index: number }) {
  const mine = index === MINE;
  return (
    <group position={[lockerX(index), 0, 0]}>
      {/* back panel and frame */}
      <mesh position={[0, LH / 2, -LD / 2 + 0.01]} receiveShadow>
        <boxGeometry args={[LW, LH, 0.02]} />
        <meshStandardMaterial color={C.navySoft} roughness={0.7} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * LW) / 2, LH / 2, 0]} castShadow receiveShadow>
          <boxGeometry args={[0.03, LH, LD]} />
          <meshStandardMaterial color={C.navy} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, LH - 0.09, 0]}>
        <boxGeometry args={[LW, 0.18, LD]} />
        <meshStandardMaterial color={C.navy} roughness={0.5} />
      </mesh>
      {/* shelf with a folded towel */}
      <mesh position={[0, 1.86, 0]}>
        <boxGeometry args={[LW - 0.03, 0.025, LD - 0.04]} />
        <meshStandardMaterial color={C.navy} />
      </mesh>
      <RoundedBox args={[0.34, 0.09, 0.28]} radius={0.03} position={[0.18, 1.92, 0]}>
        <meshStandardMaterial color={C.lily} roughness={1} />
      </RoundedBox>
      {/* hanger rail and LED strip */}
      <mesh position={[0, 1.8, -0.06]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.008, 0.008, LW - 0.04]} />
        <meshStandardMaterial color={C.steel} metalness={1} roughness={0.3} />
      </mesh>
      <mesh position={[0, LH - 0.19, LD / 2 - 0.05]}>
        <boxGeometry args={[LW - 0.08, 0.012, 0.02]} />
        <meshBasicMaterial color={mine ? [2.6, 2.7, 3] : [1.3, 1.35, 1.5]} toneMapped={false} />
      </mesh>
      <Nameplate number={NUMBERS[index]} mine={mine} />

      {mine ? (
        <>
          <MyShirt />
          <pointLight position={[0, 1.95, 0.3]} intensity={1.6} distance={2.4} color="#e8efff" />
        </>
      ) : (
        <group position={[0, 1.38, -LD / 2 + 0.14]}>
          <Shirt number={NUMBERS[index]} />
        </group>
      )}
      <Boots x={0} />
    </group>
  );
}

function Bench() {
  const width = N * (LW + GAP);
  return (
    <group position={[0, 0, LD / 2 + 0.3]}>
      <RoundedBox args={[width, 0.1, 0.44]} radius={0.04} position={[0, 0.46, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={C.navy} roughness={0.55} />
      </RoundedBox>
      <mesh position={[0, 0.39, 0]}>
        <boxGeometry args={[width - 0.04, 0.04, 0.4]} />
        <meshStandardMaterial color={C.wood} roughness={0.6} />
      </mesh>
      {[-2.4, -0.8, 0.8, 2.4].map((x) => (
        <mesh key={x} position={[x, 0.19, -0.05]} castShadow>
          <boxGeometry args={[0.05, 0.38, 0.3]} />
          <meshStandardMaterial color={C.steel} metalness={0.8} roughness={0.35} />
        </mesh>
      ))}
    </group>
  );
}

export function Lockers() {
  return (
    <Hotspot
      href="/about"
      label="My locker"
      position={[LOCKERS_X, 0, ROOM.BACK + LD / 2]}
      labelPosition={[lockerX(MINE), LH + 0.35, 0.4]}
    >
      {Array.from({ length: N }, (_, i) => (
        <Locker key={i} index={i} />
      ))}
      <Bench />
    </Hotspot>
  );
}
