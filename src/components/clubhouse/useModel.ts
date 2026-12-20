"use client";

import { useGLTF } from "@react-three/drei";
import { useMemo } from "react";
import type { Material, Mesh, MeshStandardMaterial, Object3D } from "three";
import { withBase } from "@/lib/withBase";

/**
 * A model from public/models (made in Blender, see blender/), cloned so each
 * use can have its own materials. `tweak` sees every mesh with a copy of its
 * material and may return a replacement (or null to hide the mesh).
 */
export function useModel(file: string, tweak?: (mesh: Mesh, mat: MeshStandardMaterial) => Material | null | void) {
  const { scene } = useGLTF(withBase(`/models/${file}`));
  return useMemo(() => {
    const o = scene.clone(true);
    o.traverse((m: Object3D) => {
      const mesh = m as Mesh;
      if (!mesh.isMesh) return;
      const mat = (mesh.material as MeshStandardMaterial).clone();
      mat.envMapIntensity = 2;
      mesh.castShadow = true;
      const out = tweak ? tweak(mesh, mat) : undefined;
      if (out === null) mesh.visible = false;
      else mesh.material = out ?? mat;
    });
    return o;
    // tweak is defined inline by callers; the model only needs building once per file
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene]);
}

export const preloadModel = (file: string) => useGLTF.preload(withBase(`/models/${file}`));
