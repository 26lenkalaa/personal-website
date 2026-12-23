"use client";

import { useMemo } from "react";
import { useLoader } from "@react-three/fiber";
import { type BufferGeometry, type Material, Matrix4, Mesh, MeshBasicMaterial, type MeshStandardMaterial, type Object3D, type Texture } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { assetUrl } from "@/lib/assets";
import { BAKED_PROPS, LIGHTMAP_DIR, LIGHTMAPS, PROP_LIGHT } from "./lightmaps";
import { LightmapLoader, PropLightmapLoader, useGLB } from "./loaders";

const propLightmap = (group: string) => assetUrl(`${LIGHTMAP_DIR}/props/${group}.webp`);
/** The room shell's light maps, in the one list Room and Wear load them as (one cache entry). */
export const shellLightmaps = LIGHTMAPS.map((n) => assetUrl(`${LIGHTMAP_DIR}/${n}.webp`));

// Every light map starts downloading with the models, as soon as the room's
// code runs. A prop's map used to wait until its model had arrived (useModel
// asks for the model first, and that suspends), and the shell's until the
// component asking had rendered: the last of them came in a second after
// everything else on a slow connection.
useLoader.preload(LightmapLoader, shellLightmaps);
for (const group of BAKED_PROPS) useLoader.preload(PropLightmapLoader, [propLightmap(group)]);

/**
 * A model from public/models (made in Blender, see blender/), cloned so each
 * use can have its own materials. `tweak` sees every mesh with a copy of its
 * material and may return a replacement (or null to hide the mesh).
 *
 * With `light` (a bake group, e.g. "locker-2"), the model is named
 * "bake:<group>" for the light bake, and once that group's light map exists
 * (BAKED_PROPS) its matte surfaces show the baked light instead of live
 * lighting; shiny metal, glass and light fixtures stay live (see LIVE).
 *
 * With `merge`, parts that end up with identical materials are then merged
 * into one mesh (see mergeByMaterial): fewer draw calls, for models whose
 * parts nothing moves or looks up by name afterwards.
 */
export function useModel(
  file: string,
  tweak?: (mesh: Mesh, mat: MeshStandardMaterial) => Material | null | void,
  { merge = false, light }: { merge?: boolean; light?: string } = {},
) {
  const { scene } = useGLB(assetUrl(`/models/${file}`));
  const [lightMap] = useLoader(PropLightmapLoader, light && BAKED_PROPS.has(light) ? [propLightmap(light)] : []);
  return useMemo(() => {
    const o = scene.clone(true);
    if (light) o.name = `bake:${light}`;
    o.traverse((m: Object3D) => {
      const mesh = m as Mesh;
      if (!mesh.isMesh) return;
      const mat = (mesh.material as MeshStandardMaterial).clone();
      mat.envMapIntensity = 2;
      mesh.castShadow = true;
      const out = tweak ? tweak(mesh, mat) : undefined;
      if (out === null) mesh.visible = false;
      else mesh.material = lightMap && !LIVE.test(mat.name) ? baked(out ?? mat, lightMap) : (out ?? mat);
    });
    return merge ? mergeByMaterial(o) : o;
    // tweak is defined inline by callers; the model only needs building once per file
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scene, lightMap]);
}

// Materials that keep live lighting in a baked model: metal and glass (their look
// is reflections and highlights), the light fixtures, and the upholstery, whose
// tufting and channels only read with live light on their relief (a light map
// coarse enough to ship smooths the dimples away).
const LIVE = /^(Chrome|Steel|Gold|Brass|Silver|Glass|ShelfGlass|Aluminium|DoorFrame|Hinge|Metal|LED|Downlight|Lights|FloorLights|PortalGold|Cushion|Leather|Piping|Stitch|Padding)/;

/**
 * A matte material redrawn with baked light: its own colour map (photographic
 * texture or canvas lettering, still sharp) and colour, times the light map on
 * the second UV layout. Unlit materials (already MeshBasicMaterial) pass through.
 */
function baked(material: Material, lightMap: Texture) {
  if ((material as MeshBasicMaterial).isMeshBasicMaterial) return material;
  const src = material as MeshStandardMaterial;
  const out = new MeshBasicMaterial({
    name: src.name,
    map: src.map,
    color: src.color.clone(),
    lightMap,
    lightMapIntensity: PROP_LIGHT,
    transparent: src.transparent,
    opacity: src.opacity,
    side: src.side,
    polygonOffset: src.polygonOffset,
    polygonOffsetFactor: src.polygonOffsetFactor,
    polygonOffsetUnits: src.polygonOffsetUnits,
  });
  // keep the sharper lettering patch (crispMaps), which works on any map
  out.onBeforeCompile = src.onBeforeCompile;
  out.customProgramCacheKey = src.customProgramCacheKey;
  return out;
}

export const preloadModel = (file: string) => useGLB.preload(assetUrl(`/models/${file}`));

// A stable number per object, for building comparison keys.
const ids = new WeakMap<object, number>();
let nextId = 1;
const idOf = (o: object | null | undefined) => {
  if (!o) return 0;
  if (!ids.has(o)) ids.set(o, nextId++);
  return ids.get(o)!;
};
const texKey = (t: Texture | null | undefined) =>
  t ? [idOf(t.source), t.offset.x, t.offset.y, t.repeat.x, t.repeat.y, t.rotation, t.flipY, t.wrapS, t.wrapT, t.colorSpace].join(",") : "-";

/**
 * Everything about a material that changes how it draws, so two copies made
 * the same way compare equal. Materials of other kinds (physical glass...)
 * get a key of their own and are never merged.
 */
function materialKey(mat: Material) {
  const m = mat as MeshStandardMaterial & { emissive?: { r: number; g: number; b: number } };
  if (mat.type !== "MeshStandardMaterial" && mat.type !== "MeshBasicMaterial") return `own:${idOf(mat)}`;
  const c = m.color, e = m.emissive;
  return [
    mat.type, c && [c.r, c.g, c.b], e && [e.r, e.g, e.b], m.emissiveIntensity, m.roughness, m.metalness, m.envMapIntensity,
    texKey(m.map), texKey(m.emissiveMap), texKey(m.alphaMap), texKey(m.normalMap), texKey(m.roughnessMap),
    texKey(m.metalnessMap), texKey(m.aoMap), texKey(m.lightMap), m.lightMapIntensity, m.aoMapIntensity,
    mat.transparent, mat.opacity, mat.side, mat.blending, mat.depthWrite, mat.depthTest, mat.alphaTest, mat.toneMapped,
    mat.polygonOffset, mat.polygonOffsetFactor, mat.polygonOffsetUnits, mat.vertexColors, m.wireframe, m.flatShading,
    idOf(mat.onBeforeCompile),
  ].join("|");
}

const sameLayout = (a: BufferGeometry, b: BufferGeometry) =>
  Object.keys(a.attributes).sort().join() === Object.keys(b.attributes).sort().join() && !!a.index === !!b.index;

/**
 * Merges a model's visible parts that draw identically (same material
 * settings and shadow flags) into one mesh each, so a boot is 3 draw calls
 * instead of 17. Only for static models: merged parts can no longer be moved,
 * hidden or found by name. Parts with children, or mismatched vertex data,
 * are left alone.
 */
export function mergeByMaterial<T extends Object3D>(root: T): T {
  root.updateMatrixWorld(true);
  const toRoot = new Matrix4().copy(root.matrixWorld).invert();
  const groups = new Map<string, Mesh[]>();
  root.traverse((o) => {
    const m = o as Mesh;
    // a mesh with children (a lid carrying its screen) stays, or they'd go with it
    if (!m.isMesh || !m.visible || m.children.length || Array.isArray(m.material) || m.morphTargetInfluences || (m as { isInstancedMesh?: boolean }).isInstancedMesh) return;
    const key = `${materialKey(m.material)}|${m.castShadow}|${m.receiveShadow}|${m.renderOrder}|${m.raycast === Mesh.prototype.raycast}`;
    const list = groups.get(key) ?? [];
    list.push(m);
    groups.set(key, list);
  });
  for (const meshes of groups.values()) {
    if (meshes.length < 2 || !meshes.every((m) => sameLayout(m.geometry, meshes[0].geometry))) continue;
    const parts = meshes.map((m) => m.geometry.clone().applyMatrix4(new Matrix4().multiplyMatrices(toRoot, m.matrixWorld)));
    const merged = mergeGeometries(parts, false);
    parts.forEach((g) => g.dispose());
    if (!merged) continue;
    const first = meshes[0];
    const mesh = new Mesh(merged, first.material);
    mesh.name = (first.material as Material).name;
    mesh.castShadow = first.castShadow;
    mesh.receiveShadow = first.receiveShadow;
    mesh.renderOrder = first.renderOrder;
    mesh.raycast = first.raycast;
    root.add(mesh);
    meshes.forEach((m) => m.removeFromParent());
  }
  return root;
}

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
