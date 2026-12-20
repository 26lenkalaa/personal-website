"use client";

import { RoundedBox } from "@react-three/drei";
import { useMemo, type ReactNode } from "react";
import { DoubleSide, ExtrudeGeometry, Quaternion, Shape, Vector2, Vector3 } from "three";
import { C, display, rng, text, useCanvasTexture } from "./helpers";
import { MiniBall, usePentagons } from "./Props";

/**
 * A nod to each legend in their locker: the honour or moment they're best
 * known for at Spurs, standing on the seat with an engraved plaque in front.
 */

const GOLD = { color: C.gold, metalness: 1, roughness: 0.26, envMapIntensity: 2.2 } as const;
const SILVER = { color: "#eef1f6", metalness: 1, roughness: 0.3, envMapIntensity: 2.8 } as const;

/** A small brass plaque on a stand, engraved with the honour and the year. */
function Plaque({ title, detail }: { title: string; detail: string }) {
  const tex = useCanvasTexture(512, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#d9b86c");
    g.addColorStop(1, "#b08d45");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(60,40,10,0.5)";
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = C.navyDeep;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = display(40, 800);
    ctx.letterSpacing = "3px";
    ctx.fillText(title.toUpperCase(), w / 2, h * 0.4, w - 40);
    ctx.font = text(24, 600);
    ctx.letterSpacing = "1px";
    ctx.fillText(detail, w / 2, h * 0.74, w - 40);
  });
  return (
    <group position={[0, 0, 0.15]} rotation-x={-0.45}>
      <mesh position={[0, 0.028, 0]}>
        <boxGeometry args={[0.24, 0.06, 0.008]} />
        <meshStandardMaterial color="#3a2a1a" roughness={0.6} />
      </mesh>
      <mesh position={[0, 0.028, 0.0045]}>
        <planeGeometry args={[0.23, 0.054]} />
        <meshStandardMaterial map={tex} metalness={0.6} roughness={0.35} />
      </mesh>
    </group>
  );
}

/** Turns [radius, height] pairs into a lathe outline. */
function useProfile(points: number[][]) {
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => points.map(([x, y]) => new Vector2(x, y)), []);
}

/** The Ballon d'Or: a golden ball, its panels picked out, on a golden pedestal. */
function BallonDor() {
  const r = 0.07;
  const panels = usePentagons(r);
  const pedestal = useProfile([
    [0, 0], [0.06, 0], [0.062, 0.006], [0.058, 0.012], [0.05, 0.015],
    [0.032, 0.03], [0.022, 0.05], [0.023, 0.064], [0.033, 0.073], [0.036, 0.078], [0, 0.078],
  ]);
  return (
    <group>
      <mesh castShadow>
        <latheGeometry args={[pedestal, 48]} />
        <meshStandardMaterial {...GOLD} />
      </mesh>
      <group position={[0, 0.078 + r - 0.012, 0]} rotation={[0.3, 0.5, 0]}>
        <mesh castShadow>
          <sphereGeometry args={[r, 48, 32]} />
          <meshStandardMaterial {...GOLD} />
        </mesh>
        {panels.map(({ pos, q }, i) => (
          <mesh key={i} position={pos} quaternion={q}>
            <circleGeometry args={[r * 0.33, 5]} />
            <meshStandardMaterial color="#b48c3c" metalness={1} roughness={0.36} polygonOffset polygonOffsetFactor={-2} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** A football boot from the side, extruded and bevelled so it has a real silhouette. */
function useBootGeometry() {
  return useMemo(() => {
    const s = new Shape();
    // x runs heel (-) to toe (+), y is height
    s.moveTo(-0.128, 0.008);
    s.lineTo(-0.132, 0.05);
    s.quadraticCurveTo(-0.134, 0.084, -0.112, 0.088); // heel counter up to the collar
    s.quadraticCurveTo(-0.085, 0.09, -0.068, 0.078); // collar dips at the ankle
    s.quadraticCurveTo(-0.02, 0.074, 0.03, 0.054); // instep
    s.quadraticCurveTo(0.1, 0.038, 0.126, 0.026); // down to the toe
    s.quadraticCurveTo(0.14, 0.012, 0.124, 0.008); // rounded toe
    s.lineTo(-0.128, 0.008);
    const depth = 0.06;
    const g = new ExtrudeGeometry(s, { depth, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.009, bevelSegments: 4, curveSegments: 18 });
    g.translate(0, 0, -depth / 2);
    g.rotateY(-Math.PI / 2); // length along z, toe towards +z
    return g;
  }, []);
}

/** The Premier League Golden Boot: a gold boot, studs and all, on a black plinth. */
function GoldenBoot() {
  const boot = useBootGeometry();
  return (
    // side-on to the room, so you see the boot's silhouette, not its toe
    <group rotation-y={-Math.PI / 2 + 0.35}>
      <RoundedBox args={[0.12, 0.06, 0.3]} radius={0.008} position={[0, 0.03, 0]}>
        <meshStandardMaterial color="#111318" roughness={0.25} metalness={0.3} />
      </RoundedBox>
      <group position={[0, 0.072, 0]} rotation={[-0.08, 0.3, 0]}>
        <mesh geometry={boot} castShadow>
          <meshStandardMaterial {...GOLD} />
        </mesh>
        {/* sole plate and studs */}
        <RoundedBox args={[0.074, 0.01, 0.27]} radius={0.004} position={[0, 0.002, 0]}>
          <meshStandardMaterial {...GOLD} roughness={0.34} />
        </RoundedBox>
        {[-0.09, -0.03, 0.04, 0.1].map((z) =>
          [-0.024, 0.024].map((x) => (
            <mesh key={`${x}${z}`} position={[x, -0.008, z]}>
              <cylinderGeometry args={[0.006, 0.005, 0.012, 10]} />
              <meshStandardMaterial {...GOLD} />
            </mesh>
          )),
        )}
      </group>
    </group>
  );
}

/** Bale's signed match ball from his hat-trick at the San Siro, on a walnut stand. */
function HatTrickBall() {
  const r = 0.075;
  // a few marker signatures, stuck on the ball like the panels are
  const scrawl = useCanvasTexture(128, 64, (ctx, w, h) => {
    const rand = rng(41);
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(15,20,40,0.85)";
    ctx.lineWidth = 2.4;
    ctx.lineCap = "round";
    ctx.beginPath();
    let x = 10;
    ctx.moveTo(x, h / 2);
    while (x < w - 12) {
      x += 6 + rand() * 6;
      ctx.quadraticCurveTo(x - 4, h / 2 + (rand() - 0.5) * 34, x, h / 2 + (rand() - 0.5) * 18);
    }
    ctx.stroke();
  });
  // where the signatures sit: a direction on the ball, facing straight out
  const spots = useMemo(
    () =>
      [
        { p: [0.4, 0.55, 0.73], s: 1 },
        { p: [-0.55, 0.3, 0.78], s: 0.85 },
        { p: [0.1, -0.15, 0.98], s: 0.9 },
        { p: [0.75, 0.05, 0.65], s: 0.75 },
      ].map(({ p, s }) => {
        const dir = new Vector3(p[0], p[1], p[2]).normalize();
        return { pos: dir.clone().multiplyScalar(r * 1.004), q: new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), dir), s };
      }),
    [],
  );
  return (
    <group>
      <mesh position={[0, 0.015, 0]}>
        <cylinderGeometry args={[0.055, 0.062, 0.03, 32]} />
        <meshStandardMaterial color="#5a3b24" roughness={0.45} />
      </mesh>
      <mesh position={[0, 0.036, 0]}>
        <torusGeometry args={[0.035, 0.006, 10, 32]} />
        <meshStandardMaterial {...GOLD} />
      </mesh>
      <group position={[0, 0.03 + r - 0.004, 0]} rotation={[0.15, -0.4, 0]}>
        <MiniBall radius={r} />
        {spots.map(({ pos, q, s }, i) => (
          <mesh key={i} position={pos} quaternion={q}>
            <planeGeometry args={[0.05 * s, 0.025 * s]} />
            <meshBasicMaterial map={scrawl} transparent depthWrite={false} polygonOffset polygonOffsetFactor={-4} />
          </mesh>
        ))}
      </group>
    </group>
  );
}

/** The League Cup: a lidded silver cup with three handles, ribbons in club colours. */
function LeagueCup() {
  const body = useProfile([
    [0, 0], [0.052, 0], [0.053, 0.008], [0.04, 0.016], [0.02, 0.03], [0.014, 0.058], [0.02, 0.074],
    [0.045, 0.09], [0.058, 0.115], [0.064, 0.145], [0.062, 0.168], [0.066, 0.174], [0, 0.174],
  ]);
  const lid = useProfile([
    [0, 0.174], [0.064, 0.174], [0.062, 0.181], [0.05, 0.197], [0.03, 0.207], [0.012, 0.211], [0.009, 0.22], [0, 0.22],
  ]);
  return (
    <group>
      <mesh position={[0, 0.02, 0]}>
        <cylinderGeometry args={[0.07, 0.075, 0.04, 40]} />
        <meshStandardMaterial color="#111318" roughness={0.3} metalness={0.3} />
      </mesh>
      <group position={[0, 0.04, 0]}>
        <mesh castShadow>
          <latheGeometry args={[body, 48]} />
          <meshStandardMaterial {...SILVER} />
        </mesh>
        <mesh>
          <latheGeometry args={[lid, 48]} />
          <meshStandardMaterial {...SILVER} />
        </mesh>
        <mesh position={[0, 0.232, 0]}>
          <sphereGeometry args={[0.013, 20, 16]} />
          <meshStandardMaterial {...SILVER} />
        </mesh>
        {/* three ear handles from the rim to the belly */}
        {[0, 1, 2].map((i) => (
          <group key={i} rotation-y={(i / 3) * Math.PI * 2 + 0.5}>
            <mesh position={[0.06, 0.138, 0]} rotation-z={-Math.PI / 2}>
              <torusGeometry args={[0.034, 0.0055, 10, 24, Math.PI]} />
              <meshStandardMaterial {...SILVER} />
            </mesh>
          </group>
        ))}
        {/* winners' ribbons, navy and white, tied to the handle that faces the room */}
        <group rotation-y={0.5 + (4 * Math.PI) / 3}>
          {[
            { c: C.navy, z: -0.011, rz: 0.08 },
            { c: C.lily, z: 0.011, rz: -0.08 },
          ].map(({ c, z, rz }) => (
            <mesh key={c} position={[0.097, 0.08, z]} rotation={[0, Math.PI / 2, rz]}>
              <planeGeometry args={[0.017, 0.12]} />
              <meshStandardMaterial color={c} roughness={0.7} side={DoubleSide} />
            </mesh>
          ))}
        </group>
      </group>
    </group>
  );
}

const HONOURS: Record<string, { trophy: ReactNode; title: string; detail: string }> = {
  Kane: { trophy: <BallonDor />, title: "Ballon d'Or", detail: "2026" },
  Son: { trophy: <GoldenBoot />, title: "Golden Boot", detail: "Premier League 2021–22" },
  Bale: { trophy: <HatTrickBall />, title: "Hat-trick v Inter", detail: "San Siro · 20.10.2010" },
  King: { trophy: <LeagueCup />, title: "League Cup", detail: "Winning captain · 2008" },
};

/** The honour for a player, if they have one, standing on their locker seat. */
export function Honour({ player }: { player: string }) {
  const h = HONOURS[player];
  if (!h) return null;
  return (
    <group position={[0, 0.53, -0.08]}>
      {h.trophy}
      <Plaque title={h.title} detail={h.detail} />
    </group>
  );
}
