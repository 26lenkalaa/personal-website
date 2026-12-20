"use client";

import { useGLTF } from "@react-three/drei";
import { Suspense, useMemo, type ReactNode } from "react";
import { DoubleSide, Vector2, type Mesh, type MeshStandardMaterial, type Object3D } from "three";
import { withBase } from "@/lib/withBase";
import { C, display, text, useCanvasTexture } from "./helpers";

/**
 * A nod to each legend in their locker: the honour they're best known for,
 * standing on the seat with an engraved plaque in front.
 */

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
    <group position={[0, 0, 0.16]} rotation-x={-1.05}>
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

/**
 * A trophy modelled in Blender (public/models), shown with the room's
 * reflections. Loaded on its own so the room never waits for it.
 */
function Model({ file, scale, rotationY = 0, lift = 0 }: { file: string; scale: number; rotationY?: number; lift?: number }) {
  const { scene } = useGLTF(withBase(`/models/${file}`));
  const object = useMemo(() => {
    const o = scene.clone(true);
    o.traverse((m: Object3D) => {
      const mesh = m as Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        const mat = (mesh.material as MeshStandardMaterial).clone();
        mat.envMapIntensity = 2.2;
        // polished silver mirrors the dark room and reads as black; a satin finish reads as silver
        if (mat.name === "Silver") {
          mat.roughness = 0.3;
          mat.envMapIntensity = 2.8;
        }
        mesh.material = mat;
      }
    });
    return o;
  }, [scene]);
  return <primitive object={object} scale={scale} rotation-y={rotationY} position-y={lift} />;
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
  Kane: { trophy: <Model file="ballon-dor.glb" scale={0.82} rotationY={0.3} />, title: "Ballon d'Or", detail: "2026" },
  // side-on, so you see the boot's profile and studs
  Son: { trophy: <Model file="golden-boot.glb" scale={0.95} rotationY={Math.PI / 2 - 0.62} lift={0.014} />, title: "Golden Boot", detail: "Premier League 2021–22" },
  Bale: { trophy: <Model file="champions-league.glb" scale={0.85} />, title: "Champions League", detail: "5× winner · 2014–2022" },
  King: { trophy: <LeagueCup />, title: "League Cup", detail: "Winning captain · 2008" },
};

/** The honour for a player, if they have one, standing on their locker seat. */
export function Honour({ player }: { player: string }) {
  const h = HONOURS[player];
  if (!h) return null;
  return (
    <group position={[0, 0.53, -0.08]}>
      <Suspense fallback={null}>{h.trophy}</Suspense>
      <Plaque title={h.title} detail={h.detail} />
    </group>
  );
}

for (const f of ["ballon-dor.glb", "golden-boot.glb", "champions-league.glb"]) useGLTF.preload(withBase(`/models/${f}`));
