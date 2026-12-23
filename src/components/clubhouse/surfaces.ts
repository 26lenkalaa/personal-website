// Photographic surfaces for the room: CC0 scans from Poly Haven (polyhaven.com):
// oak_veneer_01, american_walnut_veneer, white_plaster_02, dirty_carpet and leather_white (vinyl grain),
// compressed to WebP in /public/textures. Each is a set of maps for a
// MeshStandardMaterial: colour (or a grey detail to tint), relief (normal) and
// shine (roughness).
import { LOOK } from "./looks";
import { useLoader, useThree } from "@react-three/fiber";
import { useMemo } from "react";
import {
  CanvasTexture,
  Color,
  EquirectangularReflectionMapping,
  type Material,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PMREMGenerator,
  SRGBColorSpace,
  Vector2,
  type Texture,
  type WebGLRenderer,
} from "three";
import { assetUrl } from "@/lib/assets";
import { isSoftwareRenderer } from "@/lib/renderTier";
import { SurfaceLoader } from "./loaders";

const MAPS: Record<string, readonly (string | null)[]> = {
  oak: ["oak-color", "oak-normal", "oak-rough"],
  walnut: ["walnut-color", "walnut-normal", "walnut-rough"],
  plaster: ["plaster-detail", null, null],
  carpet: ["carpet-detail", null, null],
  // the leather scan's own relief, so the seats' highlights break up over the grain
  vinyl: ["vinyl-detail", "vinyl-normal", null],
};
export type SurfaceName = "oak" | "walnut" | "plaster" | "carpet" | "vinyl";

export type Surface = {
  name: SurfaceName;
  map?: Texture;
  normalMap?: Texture;
  roughnessMap?: Texture;
  normalScale: Vector2;
};

const url = (file: string) => assetUrl(`/textures/${file}.webp`);

// Each colour or detail map's average colour (sRGB, 0-1) and each shine map's
// average roughness, measured from the files, so materials can be tinted to a
// chosen colour and keep their chosen overall roughness.
const MEAN_COLOUR: Partial<Record<SurfaceName, [number, number, number]>> = {
  oak: [0.632, 0.495, 0.342],
  walnut: [0.597, 0.597, 0.597],
  plaster: [0.808, 0.808, 0.808],
  carpet: [0.683, 0.683, 0.683],
  vinyl: [0.817, 0.817, 0.817],
};
const MEAN_ROUGHNESS: Partial<Record<SurfaceName, number>> = { oak: 0.531, walnut: 0.557 };
const linear = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);

/** The material colour that makes this surface's map average out at `hex`. */
export function tintFor(name: SurfaceName, hex: string) {
  const target = new Color(hex);
  const m = MEAN_COLOUR[name] ?? [1, 1, 1];
  return new Color(target.r / linear(m[0]), target.g / linear(m[1]), target.b / linear(m[2]));
}

/** The roughness value that, under this surface's shine map, averages out at `roughness`. */
const scaledRoughness = (s: Surface, roughness: number) => (s.roughnessMap ? Math.min(1, roughness / (MEAN_ROUGHNESS[s.name] ?? 1)) : roughness);

/**
 * A material made of this surface: its maps, tinted to `color` (a hex the
 * surface should average out at), at an overall `roughness`. `varnish` (0-1)
 * adds a clear glossy coat over it, like lacquered or varnished wood.
 */
export function surfaceMaterial(s: Surface, { color, roughness, varnish }: { color?: string; roughness: number; varnish?: number }) {
  const params = {
    map: s.map,
    normalMap: s.normalMap,
    normalScale: s.normalScale.clone(),
    roughnessMap: s.roughnessMap,
    roughness: scaledRoughness(s, roughness),
    ...(color ? { color: s.map ? tintFor(s.name, color) : new Color(color) } : {}),
  };
  if (!varnish) return new MeshStandardMaterial(params);
  const m = new MeshPhysicalMaterial({ ...params, clearcoat: varnish, clearcoatRoughness: 0.22 });
  // drawn with baked light, the clear coat would be lost: see varnished. (Not
  // without a GPU, where the patch does nothing but would still count as a
  // shader of its own, built and drawn separately from the same unvarnished one.)
  if (!isSoftwareRenderer()) m.onBeforeCompile = varnished(varnish);
  return m;
}

/*
 * Varnish for wood drawn with baked light. A baked prop's matte surfaces
 * become unlit light-mapped materials (useModel's `baked`), which carry over
 * the source material's onBeforeCompile; on that unlit shader this adds the
 * lacquer's reflection back: a soft picture of the room (the lit ceiling and
 * its strips overhead, the pale walls at eye level, the dark carpet below),
 * weighted by Fresnel, so a panel seen face-on stays the colour of its wood
 * and one seen at a glancing angle takes on a sheen, as varnish does. The
 * open grain (darker pores) holds less of it than the smooth late wood, and
 * the baked light dims it, so shaded corners don't glint. Live (physical)
 * materials have their clear coat and are left alone; so is software
 * rendering, where every pixel is drawn on the CPU.
 */
const VARNISH_VERTEX = /* glsl */ `
#include <worldpos_vertex>
vVarnishPos = ( modelMatrix * vec4( transformed, 1.0 ) ).xyz;
vVarnishNormal = normalize( mat3( modelMatrix ) * normal );
`;
const VARNISH_FRAGMENT = /* glsl */ `
vec3 outgoingLight = reflectedLight.indirectDiffuse;
#ifdef USE_LIGHTMAP
{
  vec3 vn = normalize( vVarnishNormal ) * ( gl_FrontFacing ? 1.0 : - 1.0 );
  vec3 vv = normalize( cameraPosition - vVarnishPos );
  vec3 vr = reflect( - vv, vn );
  float fresnel = 0.04 + 0.96 * pow( 1.0 - clamp( dot( vn, vv ), 0.0, 1.0 ), 5.0 );
  vec3 room = mix( vec3( 0.015, 0.016, 0.02 ), vec3( 0.42, 0.39, 0.34 ), smoothstep( - 0.4, 0.08, vr.y ) );
  room += vec3( 0.95, 0.86, 0.72 ) * smoothstep( 0.3, 0.92, vr.y );
  float grain = clamp( luminance( diffuseColor.rgb ) / max( luminance( diffuse ) * 0.28, 1e-3 ), 0.0, 1.6 );
  float pores = mix( 0.45, 1.0, smoothstep( 0.55, 1.15, grain ) );
  float lit = clamp( luminance( lightMapTexel.rgb ) * lightMapIntensity * RECIPROCAL_PI * 0.9, 0.0, 1.0 );
  outgoingLight += room * fresnel * pores * lit * varnishStrength;
}
#endif
`;
const varnishes = new Map<number, Material["onBeforeCompile"]>();
/** The onBeforeCompile behind a varnish of `strength`, one per strength so equal materials still merge. */
function varnished(strength: number) {
  let patch = varnishes.get(strength);
  if (!patch) {
    patch = (shader) => {
      if (isSoftwareRenderer() || !shader.fragmentShader.includes("vec3 outgoingLight = reflectedLight.indirectDiffuse;")) return;
      shader.uniforms.varnishStrength = { value: strength };
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vVarnishPos;\nvarying vec3 vVarnishNormal;")
        .replace("#include <worldpos_vertex>", VARNISH_VERTEX);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 vVarnishPos;\nvarying vec3 vVarnishNormal;\nuniform float varnishStrength;")
        .replace("vec3 outgoingLight = reflectedLight.indirectDiffuse;", VARNISH_FRAGMENT);
    };
    varnishes.set(strength, patch);
  }
  return patch;
}

/**
 * Satin lacquer over a model's own colour (the navy locker frames and ends):
 * a clear coat that picks up the strip lights, over a softer base.
 */
export function lacquer(material: MeshStandardMaterial) {
  return new MeshPhysicalMaterial({
    color: material.color.clone(),
    roughness: Math.max(material.roughness, 0.45),
    clearcoat: 0.6,
    clearcoatRoughness: 0.16,
  });
}

/**
 * One surface's maps, repeated `repeat` times across the mesh's UVs (each use
 * gets its own copies, sharing the image and its GPU upload). `relief` scales
 * the normal map's strength; `turn` rotates the maps a quarter turn, so the
 * grain runs along the mesh's V instead of its U.
 */
export function useSurface(name: SurfaceName, repeat: [number, number] = [1, 1], relief = 1, turn = false): Surface {
  const files = MAPS[name];
  const urls = files.filter((f): f is string => f !== null).map(url);
  const loaded = useLoader(SurfaceLoader, urls);
  const [rx, ry] = repeat;
  return useMemo(() => {
    const byFile = new Map(files.filter((f): f is string => f !== null).map((f, i) => [f, loaded[i]]));
    const copy = (file: string | null) => {
      if (!file) return undefined;
      const t = byFile.get(file)!.clone();
      t.repeat.set(rx, ry);
      if (turn) t.rotation = Math.PI / 2;
      // full anisotropic filtering (three caps it at the GPU's limit): the
      // grain on a panel seen side-on, and the carpet into the distance, stay
      // sharp instead of smearing into stripes. Without a GPU it's left as loaded.
      if (!isSoftwareRenderer()) t.anisotropy = 16;
      t.needsUpdate = true;
      return t;
    };
    const [map, normal, rough] = files;
    return { name, map: copy(map), normalMap: copy(normal), roughnessMap: copy(rough), normalScale: new Vector2(relief, relief) };
  }, [name, files, loaded, rx, ry, relief, turn]);
}

/** A copy of a model's own upholstery material with a photographed vinyl grain in its colour. */
export function grained(material: MeshStandardMaterial, vinyl: Surface) {
  const m = material.clone();
  m.map = vinyl.map ?? null;
  m.color = tintFor("vinyl", `#${material.color.getHexString()}`);
  // the night look's leather is a deeper navy: under its stronger spots the old blue read royal
  if (LOOK.bake === "matchday") m.color.multiplyScalar(0.62);
  return m;
}

/*
 * Reflections for the small polished metal (the trophies and honours). The
 * room's own captured reflections see the open front of the room as black,
 * and a trophy faces that way: silver came out black, gold brown, or, turned
 * to the cabinet's lights, a flat white. This is a soft picture of a lit
 * dressing room all the way round instead: warm ceiling strips, pale walls at
 * eye level with pools of light, a navy dado and the charcoal carpet, painted
 * once into a small panorama and prefiltered. Polished metal then reads as
 * metal from any side. Not without a GPU, where metals draw without reflections.
 */
const metalEnvs = new WeakMap<WebGLRenderer, Texture>();
function metalEnvironment(gl: WebGLRenderer) {
  let env = metalEnvs.get(gl);
  if (env) return env;
  const w = 512;
  const h = 256;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d")!;
  const band = (top: number, bottom: number, from: string, to: string) => {
    const g = ctx.createLinearGradient(0, top, 0, bottom);
    g.addColorStop(0, from);
    g.addColorStop(1, to);
    ctx.fillStyle = g;
    ctx.fillRect(0, top, w, bottom - top);
  };
  // rows run from straight up (0) to straight down (h): row = (0.5 - elevation / 180) * h
  const row = (elevation: number) => (0.5 - elevation / 180) * h;
  band(0, row(40), "#2b2927", "#3d3934"); // the ceiling, lit by its own strips
  // the navy soffit round the top of the walls, 22-40 degrees up: what the
  // CVC shield, leaning back 13 degrees, mostly reflects towards the room, so
  // its face reads as deep silver with the engraving on it, not as white card
  band(row(40), row(22), "#1b2448", "#3a4163");
  band(row(22), row(-12), "#b3a998", "#91897c"); // the pale walls at eye level
  band(row(-12), row(-22), "#1d2850", "#141d3a"); // the navy dado
  band(row(-22), h, "#17181b", "#0a0b0d"); // the carpet
  // What stands round the walls breaks the pale band up, so polished metal
  // shows light and dark as it turns, not one flat tone: the dark timber of the
  // lockers, doorways, the navy panels. (u 0.75 is the room's open front, which
  // a trophy facing the room reflects: an edge there gives its face a gradient.)
  const blocks: [number, number, string][] = [
    [0.08, 0.17, "#3d2a1c"],
    [0.3, 0.35, "#101318"],
    [0.5, 0.6, "#1b2552"],
    [0.73, 0.84, "#2e2219"],
    [0.95, 1.0, "#101318"],
  ];
  ctx.filter = "blur(4px)";
  for (const [u0, u1, colour] of blocks) {
    ctx.fillStyle = colour;
    ctx.fillRect(u0 * w, row(15), (u1 - u0) * w, row(-20) - row(15));
  }
  ctx.filter = "none";
  // pools of warm light down the walls, unevenly spaced, as from downlights
  for (const [x, s] of [[0.03, 0.9], [0.23, 1], [0.43, 1.1], [0.66, 1], [0.89, 0.85]] as const) {
    const g = ctx.createRadialGradient(x * w, row(14), 0, x * w, row(14), h * 0.11);
    g.addColorStop(0, `rgba(255,238,210,${0.7 * s})`);
    g.addColorStop(1, "rgba(255,238,210,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, row(22), w, row(-12) - row(22));
  }
  // the ceiling's light strips: long soft bars overhead, and the downlights
  ctx.filter = "blur(2px)";
  ctx.fillStyle = "#fff6e8";
  for (const e of [78, 66, 54]) ctx.fillRect(0, row(e), w, h * 0.016);
  for (const x of [0.1, 0.36, 0.6, 0.86]) ctx.fillRect(w * x - w * 0.04, h * 0.01, w * 0.08, h * 0.035);
  ctx.filter = "none";
  const tex = new CanvasTexture(c);
  tex.mapping = EquirectangularReflectionMapping;
  tex.colorSpace = SRGBColorSpace;
  const pmrem = new PMREMGenerator(gl);
  env = pmrem.fromEquirectangular(tex).texture;
  pmrem.dispose();
  tex.dispose();
  metalEnvs.set(gl, env);
  return env;
}

/** The polished metals' reflections (see metalEnvironment), or null without a GPU. */
export function useMetalEnvironment() {
  const gl = useThree((s) => s.gl);
  return useMemo(() => (isSoftwareRenderer() ? null : metalEnvironment(gl)), [gl]);
}
