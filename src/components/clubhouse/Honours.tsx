"use client";

import { useMemo, type ReactNode } from "react";
import { type Material, type Mesh, type MeshStandardMaterial, type Object3D } from "three";
import { assetUrl } from "@/lib/assets";
import { useGLB } from "./loaders";
import { C, display, text, useCanvasTexture } from "./helpers";
import { crispOnCompile, mergeByMaterial } from "./useModel";
import { useMetalEnvironment } from "./surfaces";
import { Later, Optional } from "./Optional";

/**
 * A nod to each legend in their locker: the honour they're best known for,
 * standing on the seat with an engraved plaque in front.
 */

/** A small brass plaque on a stand, engraved with the honour and the year. */
function Plaque({ title, detail }: { title: string; detail: string }) {
  const env = useMetalEnvironment();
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
        {/* brushed brass, reflecting a lit room (useMetalEnvironment) so it reads as metal, not card */}
        <meshStandardMaterial map={tex} metalness={0.7} roughness={0.38} envMap={env} envMapIntensity={1.1} onBeforeCompile={crispOnCompile} />
      </mesh>
    </group>
  );
}


/**
 * A trophy modelled in Blender (public/models), shown with the room's
 * reflections. Loaded on its own so the room never waits for it.
 */
function Model({ file, scale, rotationY = 0, lift = 0 }: { file: string; scale: number; rotationY?: number; lift?: number }) {
  const { scene } = useGLB(assetUrl(`/models/${file}`));
  const env = useMetalEnvironment();
  const object = useMemo(() => {
    const o = scene.clone(true);
    const copies = new Map<Material, MeshStandardMaterial>();
    o.traverse((m: Object3D) => {
      const mesh = m as Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        const source = mesh.material as MeshStandardMaterial;
        let mat = copies.get(source);
        if (!mat) {
          mat = source.clone();
          mat.envMapIntensity = 2.2;
          // The metals reflect a lit room all round (useMetalEnvironment): the
          // room's own reflections are black towards its open front, which the
          // honours face, so the silver cups came out black.
          if (mat.metalness > 0.5) mat.envMap = env;
          // polished gold: its own warm reflectance, satin enough to keep its shape
          if (mat.name.startsWith("Gold")) {
            mat.color.setRGB(0.9, 0.6, 0.2);
            mat.roughness = Math.min(mat.roughness, 0.28);
            mat.envMapIntensity = 1.6;
          }
          // polished silver: bright and faintly cool, with the room's light
          // strips and walls showing in it, so the cups read as silver
          if (mat.name === "Silver") {
            mat.color.setRGB(0.6, 0.62, 0.65);
            mat.roughness = 0.2;
            mat.envMapIntensity = 1.5;
          }
          copies.set(source, mat);
        }
        mesh.material = mat;
      }
    });
    // parts sharing a finish draw as one mesh (the golden boot is 2, not 20)
    return mergeByMaterial(o);
  }, [scene, env]);
  return <primitive object={object} scale={scale} rotation-y={rotationY} position-y={lift} />;
}

const HONOURS: Record<string, { trophy: ReactNode; title: string; detail: string }> = {
  Kane: { trophy: <Model file="ballon-dor.glb" scale={0.82} rotationY={0.3} />, title: "Ballon d'Or", detail: "2026" },
  // side-on, so you see the boot's profile and studs
  Son: { trophy: <Model file="golden-boot.glb" scale={0.95} rotationY={Math.PI / 2 - 0.62} lift={0.014} />, title: "Golden Boot", detail: "Premier League 2021–22" },
  // the "big ears", tall enough to read as the real trophy from the locker view
  Bale: { trophy: <Model file="champions-league.glb" scale={1.1} />, title: "Champions League", detail: "5× winner · 2014–2022" },
  // the 2008 trophy as Spurs lifted it: open cup, chased silver, white streamers
  King: { trophy: <Model file="league-cup.glb" scale={1} />, title: "League Cup", detail: "Winning captain · 2008" },
};

/** The honour for a player, if they have one, standing on their locker seat. */
export function Honour({ player }: { player: string }) {
  const h = HONOURS[player];
  if (!h) return null;
  return (
    <group position={[0, 0.53, -0.08]}>
      {/* the honours arrive just after the room is revealed (170 KB the first view needn't wait for) */}
      <Optional>
        <Later>{h.trophy}</Later>
      </Optional>
      <Plaque title={h.title} detail={h.detail} />
    </group>
  );
}

