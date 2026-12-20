"use client";

import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { AdditiveBlending, DoubleSide, type Group, type Texture } from "three";
import { site } from "@/content/site";
import { springOut, C, useCanvasTexture, useEased, useGlowTexture, useIsAt, useWoodTexture } from "./helpers";
import { Hotspot } from "./Hotspot";
import { Sign } from "./Sign";
import { ROOM } from "./Room";
import { Shirt, drawKitName, drawKitNumber } from "./Shirt";

const N = 5;
const LW = 0.92;
const LH = 2.2;
const LD = 0.5;
const GAP = 0.02;
const MINE = 2;
const NUMBERS = [1, 7, site.number, 17, 23];
export const LOCKERS_X = 0;
export const lockerX = (i: number) => (i - (N - 1) / 2) * (LW + GAP);

function Nameplate({ number, mine }: { number: number; mine: boolean }) {
  const tex = useCanvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = mine ? C.lily : "#dfe4ec";
    ctx.fillRect(0, 0, w, h);
    if (mine) {
      drawKitName(ctx, site.name.split(" ").slice(-1)[0], w * 0.6, h / 2 + 2, 260, 46);
      drawKitNumber(ctx, String(number), w * 0.16, h / 2, 74, 110);
    } else {
      drawKitNumber(ctx, String(number), w / 2, h / 2, 74, 130);
    }
  });
  return (
    <mesh position={[0, LH - 0.1, LD / 2 + 0.022]}>
      <planeGeometry args={[mine ? 0.52 : 0.34, mine ? 0.13 : 0.085]} />
      {/* my plate sits right under the brightest light, so tone it down */}
      <meshStandardMaterial map={tex} roughness={0.5} color={mine ? "#9aa3b3" : "#ffffff"} />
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
    const k = springOut(t.current);
    // hanging spot -> floating in front of the locker
    g.position.set(0, 1.38 + k * 0.12 + Math.sin(state.clock.elapsedTime * 1.6) * 0.015 * k, -LD / 2 + 0.14 + k * 0.8);
    spin.current = at ? spin.current + dt * 0.6 : spin.current * (1 - Math.min(dt * 3, 1));
    g.rotation.y = spin.current * k;
    g.scale.setScalar(1 + k * 0.1);
  });

  return (
    <group ref={ref}>
      <Shirt number={site.number} name={site.name.split(" ").slice(-1)[0]} front />
    </group>
  );
}

/** A soft cone of light falling from the top of a cubicle. */
function LightCone({ strength = 1 }: { strength?: number }) {
  const glow = useGlowTexture();
  return (
    <mesh position={[0, LH - 0.95, 0.02]}>
      <coneGeometry args={[0.42, 1.5, 32, 1, true]} />
      <meshBasicMaterial
        map={glow}
        color="#dfe8ff"
        transparent
        opacity={0.03 * strength}
        blending={AdditiveBlending}
        depthWrite={false}
        side={DoubleSide}
      />
    </mesh>
  );
}

function Locker({ index, oak }: { index: number; oak: Texture }) {
  const mine = index === MINE;
  return (
    <group position={[lockerX(index), 0, 0]}>
      {/* oak back panel */}
      <mesh position={[0, LH / 2, -LD / 2 + 0.01]} receiveShadow>
        <boxGeometry args={[LW, LH, 0.02]} />
        <meshStandardMaterial map={oak} roughness={0.55} />
      </mesh>
      {/* navy frame with softened edges */}
      {[-1, 1].map((s) => (
        <RoundedBox key={s} args={[0.04, LH, LD]} radius={0.012} position={[(s * LW) / 2, LH / 2, 0]} castShadow receiveShadow>
          <meshStandardMaterial color={C.navy} roughness={0.4} />
        </RoundedBox>
      ))}
      <RoundedBox args={[LW + 0.04, 0.2, LD + 0.02]} radius={0.015} position={[0, LH - 0.1, 0.01]} castShadow>
        <meshStandardMaterial color={C.navy} roughness={0.4} />
      </RoundedBox>
      {/* shelf with a folded towel */}
      <mesh position={[0, 1.86, 0]}>
        <boxGeometry args={[LW - 0.03, 0.025, LD - 0.04]} />
        <meshStandardMaterial map={oak} roughness={0.5} />
      </mesh>
      <RoundedBox args={[0.34, 0.09, 0.28]} radius={0.03} position={[0.18, 1.92, 0]}>
        <meshStandardMaterial color={C.lily} roughness={1} />
      </RoundedBox>
      {/* hanger rail, hanger and downlight */}
      <mesh position={[0, 1.8, -0.06]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.008, 0.008, LW - 0.04]} />
        <meshStandardMaterial color={C.steel} metalness={1} roughness={0.25} />
      </mesh>
      <mesh position={[0, LH - 0.205, 0.05]} rotation-x={Math.PI / 2}>
        <circleGeometry args={[0.04, 24]} />
        <meshBasicMaterial color={mine ? [1.1, 1.1, 1.15] : [1.0, 1.0, 1.05]} toneMapped={false} />
      </mesh>
      <LightCone strength={mine ? 1.8 : 1} />
      <Nameplate number={NUMBERS[index]} mine={mine} />
      {/* seat cushion inside each cubicle */}
      <RoundedBox args={[LW - 0.06, 0.06, LD - 0.06]} radius={0.025} position={[0, 0.5, 0]} castShadow>
        <meshStandardMaterial color={C.navySoft} roughness={0.6} />
      </RoundedBox>

      {mine ? (
        <>
          <MyShirt />
          {/* low and in front, so it lights the shirt without blowing out the nameplate */}
          <pointLight position={[0, 1.5, 0.45]} intensity={0.6} distance={2} color="#e8efff" />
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

function Bench({ oak }: { oak: Texture }) {
  const width = N * (LW + GAP);
  const glow = useGlowTexture();
  return (
    <group position={[0, 0, LD / 2 + 0.3]}>
      {/* padded leather top with a stitched seam */}
      <RoundedBox args={[width, 0.1, 0.44]} radius={0.045} smoothness={6} position={[0, 0.47, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={C.navy} roughness={0.38} />
      </RoundedBox>
      <mesh position={[0, 0.521, 0]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[width - 0.1, 0.006]} />
        <meshBasicMaterial color="#3a4c96" />
      </mesh>
      <mesh position={[0, 0.4, 0]}>
        <boxGeometry args={[width - 0.04, 0.04, 0.4]} />
        <meshStandardMaterial map={oak} roughness={0.5} />
      </mesh>
      {[-2.1, -0.7, 0.7, 2.1].map((x) => (
        <mesh key={x} position={[x, 0.19, -0.05]} castShadow>
          <boxGeometry args={[0.05, 0.38, 0.3]} />
          <meshStandardMaterial color={C.steel} metalness={0.9} roughness={0.25} />
        </mesh>
      ))}
      {/* LED strip under the bench, and its glow on the floor */}
      <mesh position={[0, 0.37, 0.17]}>
        <boxGeometry args={[width - 0.1, 0.01, 0.01]} />
        <meshBasicMaterial color={[0.6, 0.72, 1.0]} toneMapped={false} />
      </mesh>
      <mesh position={[0, 0.006, 0.45]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[width, 0.9]} />
        <meshBasicMaterial map={glow} color="#7fa8ff" transparent opacity={0.14} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  );
}

export function Lockers() {
  const oak = useWoodTexture("#a77d55", [1, 2.4], 9);
  return (
    <Hotspot
      href="/about"
      label="My locker"
      tag="About"
      position={[LOCKERS_X, 0, ROOM.BACK + LD / 2 + 0.06]}
      labelPosition={[lockerX(MINE), LH + 0.35, 0.4]}
    >
      {Array.from({ length: N }, (_, i) => (
        <Locker key={i} index={i} oak={oak} />
      ))}
      <Bench oak={oak} />
      <Sign text="ABOUT ME" width={1.2} height={0.24} position={[lockerX(MINE), LH + 0.2, LD / 2 - 0.02]} />
    </Hotspot>
  );
}
