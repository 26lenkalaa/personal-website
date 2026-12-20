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

// Four taps on a rotated grid, a quarter-pixel apart, from one mip level finer
// than the GPU would pick. Plain trilinear filtering blends in a mip level that
// is smaller than the text is on screen, which is what made small lettering
// look soft from across the room; this is as sharp as the finer level without
// its shimmer. Costs three extra texture reads on a handful of small surfaces.
const SHARP_SAMPLER = /* glsl */ `
vec4 sharpTexture( sampler2D tex, vec2 uv ) {
  vec2 dx = dFdx( uv );
  vec2 dy = dFdy( uv );
  return 0.25 * (
    texture2D( tex, uv + 0.125 * dx + 0.375 * dy, -1.0 ) +
    texture2D( tex, uv - 0.375 * dx + 0.125 * dy, -1.0 ) +
    texture2D( tex, uv - 0.125 * dx - 0.375 * dy, -1.0 ) +
    texture2D( tex, uv + 0.375 * dx - 0.125 * dy, -1.0 ) );
}
`;

/**
 * The `onBeforeCompile` behind crispMaps, for JSX materials:
 * `<meshStandardMaterial map={tex} onBeforeCompile={crispOnCompile} />`.
 * Module-level so every patched material shares one program (three keys
 * programs on this function's source).
 */
export function crispOnCompile(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>\n${SHARP_SAMPLER}`)
    .replace(
      "#include <map_fragment>",
      "#ifdef USE_MAP\n\tdiffuseColor *= sharpTexture( map, vMapUv );\n#endif",
    )
    .replace(
      "#include <emissivemap_fragment>",
      "#ifdef USE_EMISSIVEMAP\n\ttotalEmissiveRadiance *= sharpTexture( emissiveMap, vEmissiveMapUv ).rgb;\n#endif",
    );
}

/**
 * Makes a material's colour and emissive maps sample crisply when they're
 * shown smaller than their texture (lettering, labels, screens). Call it on a
 * material you own (a new one or a clone), not on one from a hook.
 */
export function crispMaps<M extends Material>(mat: M): M {
  mat.onBeforeCompile = crispOnCompile;
  return mat;
}
