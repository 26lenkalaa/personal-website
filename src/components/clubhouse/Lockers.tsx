"use client";

import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { AdditiveBlending, DoubleSide, type Group, type Texture } from "three";
import { site } from "@/content/site";
import { springOut, C, rng, useCanvasTexture, useEased, useGlowTexture, useIsAt, useWoodTexture } from "./helpers";
import { Hotspot } from "./Hotspot";
import { Sign } from "./Sign";
import { ROOM } from "./Room";
import { Shirt, drawKitName, drawKitNumber } from "./Shirt";
import { Boot, type BootStyle } from "./Boot";
import { Honour } from "./Honours";

const N = 5;
const LW = 0.92;
const LH = 2.2;
const LD = 0.5;
const GAP = 0.02;
const MINE = 2;
// Spurs legends either side of me, each in the number they made famous.
const MY_NAME = site.name.split(" ").slice(-1)[0];
const PLAYERS: { number: number; name: string }[] = [
  { number: 10, name: "Kane" },
  { number: 7, name: "Son" },
  { number: site.number, name: MY_NAME },
  { number: 11, name: "Bale" },
  { number: 26, name: "King" },
];
export const LOCKERS_X = 0;
export const lockerX = (i: number) => (i - (N - 1) / 2) * (LW + GAP);

function Nameplate({ number, name, mine }: { number: number; name: string; mine: boolean }) {
  const tex = useCanvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = mine ? C.lily : "#dfe4ec";
    ctx.fillRect(0, 0, w, h);
    drawKitName(ctx, name, w * 0.6, h / 2 + 2, 260, 46);
    drawKitNumber(ctx, String(number), w * 0.16, h / 2, 74, 110);
  });
  return (
    <mesh position={[0, LH - 0.1, LD / 2 + 0.022]}>
      <planeGeometry args={[mine ? 0.52 : 0.44, mine ? 0.13 : 0.11]} />
      {/* my plate sits right under the brightest light, so tone it down */}
      <meshStandardMaterial map={tex} roughness={0.5} color={mine ? "#9aa3b3" : "#ffffff"} />
    </mesh>
  );
}


// Every player's boots are different: colours, and how they were left.
const BOOTS: BootStyle[] = [
  { upper: "#0b0f1a", accent: "#f5f7fb", sole: "#f5f7fb", pose: "neat" },
  { upper: "#f5f7fb", accent: "#132257", sole: "#132257", pose: "angled" },
  { upper: "#132257", accent: "#c9a55a", sole: "#c9a55a", pose: "neat" }, // mine
  { upper: "#7fb2ff", accent: "#0c1636", sole: "#0c1636", pose: "tipped" },
  { upper: "#c9d1de", accent: "#132257", sole: "#2a2f3a", pose: "apart" },
];

function Boots({ style }: { style: BootStyle }) {
  // [x, rotY, tiltZ] for the left and right boot, by how they were left
  const poses: Record<BootStyle["pose"], [number, number, number][]> = {
    neat: [
      [-0.06, 0, 0],
      [0.06, 0, 0],
    ],
    angled: [
      [-0.07, 0.25, 0],
      [0.06, -0.15, 0],
    ],
    tipped: [
      [-0.07, 0.1, 0],
      [0.09, -0.6, 1.35],
    ],
    apart: [
      [-0.13, 0.35, 0],
      [0.1, -0.3, 0],
    ],
  };
  return (
    <group position={[0, 0.012, LD / 2 + 0.22]}>
      {poses[style.pose].map(([x, ry, rz], i) => (
        <group key={i} position={[x, rz ? 0.045 : 0, 0]} rotation={[0, ry, rz]}>
          <Boot style={style} />
        </group>
      ))}
    </group>
  );
}


function Headphones() {
  return (
    <group position={[0.16, 1.9, 0]} rotation={[0.2, 0.4, 0]}>
      <mesh rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.07, 0.01, 8, 24, Math.PI]} />
        <meshStandardMaterial color="#14171f" roughness={0.4} />
      </mesh>
      {[-1, 1].map((sd) => (
        <mesh key={sd} position={[sd * 0.07, 0, 0]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.03, 0.03, 0.025, 20]} />
          <meshStandardMaterial color={sd < 0 ? "#14171f" : "#14171f"} roughness={0.4} />
        </mesh>
      ))}
    </group>
  );
}

function Cap() {
  return (
    <group position={[0.15, 1.89, 0]} rotation-y={-0.5}>
      <mesh>
        <sphereGeometry args={[0.075, 20, 12, 0, Math.PI * 2, 0, Math.PI / 2]} />
        <meshStandardMaterial color={C.navy} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.003, 0.09]} rotation-x={-0.12}>
        <boxGeometry args={[0.13, 0.008, 0.07]} />
        <meshStandardMaterial color={C.navy} roughness={0.8} />
      </mesh>
      <mesh position={[0, 0.076, 0]}>
        <sphereGeometry args={[0.01, 8, 8]} />
        <meshStandardMaterial color={C.lily} />
      </mesh>
    </group>
  );
}

function ShinPads() {
  return (
    <group position={[0.14, 1.95, -0.06]}>
      {[-0.05, 0.05].map((x, i) => (
        <group key={x} position={[x, 0, 0]} rotation={[-0.25, 0, i ? 0.08 : -0.06]}>
          <RoundedBox args={[0.08, 0.15, 0.02]} radius={0.01}>
            <meshStandardMaterial color={C.lily} roughness={0.5} />
          </RoundedBox>
          <mesh position={[0, 0, 0.011]}>
            <planeGeometry args={[0.05, 0.11]} />
            <meshStandardMaterial color={C.navySoft} roughness={0.5} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

/** What sits on each player's top shelf. */
function ShelfItem({ index }: { index: number }) {
  switch (index) {
    case 1:
      return <Headphones />;
    case 2:
      return null;
    case 3:
      return <Cap />;
    case 4:
      return <ShinPads />;
    default:
      return null;
  }
}

/** My shirt: hangs in the locker, then lifts out towards you on the About page, back facing out. */
function MyShirt() {
  const at = useIsAt("/about");
  const t = useEased(at, 2.6);
  const ref = useRef<Group>(null);

  useFrame((state) => {
    const g = ref.current;
    if (!g) return;
    const k = springOut(t.current);
    // hanging spot -> floating just in front of the locker, with a gentle bob; it never turns
    g.position.set(0, 1.38 + k * 0.12 + Math.sin(state.clock.elapsedTime * 1.6) * 0.012 * k, -LD / 2 + 0.14 + k * 0.8);
    g.scale.setScalar(1 + k * 0.1);
  });

  return (
    <group ref={ref}>
      <Shirt number={site.number} name={MY_NAME} />
    </group>
  );
}

/** A soft cone of light falling from the top of a cubicle. */
function LightCone({ strength = 1 }: { strength?: number }) {
  const glow = useGlowTexture();
  return (
    <mesh position={[0, LH - 0.95, 0.02]}>
      {/* narrow enough to stay inside the cubicle: wider cones poked through the wall */}
      <coneGeometry args={[0.22, 1.5, 32, 1, true]} />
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

/**
 * The back of a cubicle: vertical oak slats, with the shading a recessed box
 * gets baked in (darker under the header, at the sides and behind the seat).
 * That soft occlusion is most of what makes it read as a real cubicle.
 */
function useCubicleBack() {
  return useCanvasTexture(
    320,
    760,
    (ctx, w, h) => {
      const r = rng(23);
      ctx.fillStyle = "#8c6a4b";
      ctx.fillRect(0, 0, w, h);
      // fine vertical grain
      for (let i = 0; i < 260; i++) {
        const x = r() * w;
        ctx.fillStyle = r() < 0.6 ? `rgba(40,22,10,${0.03 + r() * 0.05})` : `rgba(255,232,205,${0.02 + r() * 0.03})`;
        ctx.fillRect(x, 0, 0.6 + r() * 1.4, h);
      }
      // slat grooves, each with a lit edge
      const slats = 6;
      for (let i = 1; i < slats; i++) {
        const x = (i * w) / slats;
        ctx.fillStyle = "rgba(25,14,6,0.55)";
        ctx.fillRect(x - 1.5, 0, 3, h);
        ctx.fillStyle = "rgba(255,235,210,0.12)";
        ctx.fillRect(x + 1.5, 0, 1.2, h);
      }
      const shade = (x0: number, y0: number, x1: number, y1: number, a: number) => {
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, `rgba(6,8,20,${a})`);
        g.addColorStop(1, "rgba(6,8,20,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      };
      shade(0, 0, 0, h * 0.2, 0.6); // under the header
      shade(0, 0, w * 0.16, 0, 0.42); // left side wall
      shade(w, 0, w * 0.84, 0, 0.42); // right side wall
      shade(0, h, 0, h * 0.72, 0.35); // behind and below the seat
    },
    undefined,
    1,
  );
}

function Locker({ index, oak, back }: { index: number; oak: Texture; back: Texture }) {
  const mine = index === MINE;
  return (
    <group position={[lockerX(index), 0, 0]}>
      {/* oak back panel */}
      <mesh position={[0, LH / 2, -LD / 2 + 0.01]} receiveShadow>
        <boxGeometry args={[LW, LH, 0.02]} />
        <meshStandardMaterial map={back} roughness={0.6} />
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
      <ShelfItem index={index} />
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
      <Nameplate number={PLAYERS[index].number} name={PLAYERS[index].name} mine={mine} />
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
        <>
          <group position={[0, 1.38, -LD / 2 + 0.14]}>
            <Shirt number={PLAYERS[index].number} name={PLAYERS[index].name} sharpness={1.5} />
          </group>
          <Honour player={PLAYERS[index].name} />
        </>
      )}
      <Boots style={BOOTS[index]} />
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
  const oak = useWoodTexture("#8c6a4b", [1, 2.4], 9);
  const back = useCubicleBack();
  return (
    <Hotspot
      href="/about"
      label="my locker"
     
      position={[LOCKERS_X, 0, ROOM.BACK + LD / 2 + 0.06]}
      labelPosition={[lockerX(MINE), LH + 0.35, 0.4]}
    >
      {Array.from({ length: N }, (_, i) => (
        <Locker key={i} index={i} oak={oak} back={back} />
      ))}
      <Bench oak={oak} />
      <Sign text="ABOUT ME" width={1.2} height={0.24} position={[lockerX(MINE), LH + 0.2, LD / 2 - 0.02]} />
    </Hotspot>
  );
}
