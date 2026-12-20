"use client";

import { useGLTF } from "@react-three/drei";
import { Suspense, useMemo } from "react";
import { type Material, type Mesh, type MeshStandardMaterial, type Object3D } from "three";
import { withBase } from "@/lib/withBase";
import { mergeByMaterial } from "./useModel";

export type BootStyle = { upper: string; accent: string; sole: string; pose: "neat" | "angled" | "tipped" | "apart" };

const FILE = withBase("/models/cleat.glb");

/**
 * One football boot, modelled in Blender (public/models/cleat.glb), recoloured
 * per player: upper, sole and studs, and laces. Toe faces +z, studs on the floor.
 */
export function Boot({ style }: { style: BootStyle }) {
  return (
    <Suspense fallback={null}>
      <BootModel style={style} />
    </Suspense>
  );
}

function BootModel({ style }: { style: BootStyle }) {
  const { scene } = useGLTF(FILE);
  const object = useMemo(() => {
    const o = scene.clone(true);
    const colour: Record<string, string> = { Upper: style.upper, Sole: style.sole, Accent: style.accent };
    // one recoloured copy of each of the model's three materials...
    const copies = new Map<Material, MeshStandardMaterial>();
    o.traverse((m: Object3D) => {
      const mesh = m as Mesh;
      if (!mesh.isMesh) return;
      const source = mesh.material as MeshStandardMaterial;
      let mat = copies.get(source);
      if (!mat) {
        mat = source.clone();
        if (colour[mat.name]) mat.color.set(colour[mat.name]);
        copies.set(source, mat);
      }
      mesh.material = mat;
      mesh.castShadow = true;
    });
    // ...so the upper, laces, sole and ten studs draw as 3 meshes, not 17
    return mergeByMaterial(o);
  }, [scene, style]);
  // the model's toe points to -z and its studs sit just below its origin
  return <primitive object={object} rotation-y={Math.PI} position-y={0.0085} />;
}

useGLTF.preload(FILE);
