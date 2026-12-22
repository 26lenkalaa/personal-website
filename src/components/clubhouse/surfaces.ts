// Photographic surfaces for the room: CC0 scans from Poly Haven (polyhaven.com):
// oak_veneer_01, american_walnut_veneer, white_plaster_02, dirty_carpet and leather_white (vinyl grain),
// compressed to WebP in /public/textures. Each is a set of maps for a
// MeshStandardMaterial: colour (or a grey detail to tint), relief (normal) and
// shine (roughness).
import { LOOK } from "./looks";
import { useLoader } from "@react-three/fiber";
import { useMemo } from "react";
import { Color, MeshPhysicalMaterial, MeshStandardMaterial, Vector2, type Texture } from "three";
import { assetUrl } from "@/lib/assets";
import { SurfaceLoader } from "./loaders";

const MAPS: Record<string, readonly (string | null)[]> = {
  oak: ["oak-color", "oak-normal", "oak-rough"],
  walnut: ["walnut-color", "walnut-normal", "walnut-rough"],
  plaster: ["plaster-detail", null, null],
  carpet: ["carpet-detail", null, null],
  vinyl: ["vinyl-detail", null, null],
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
  return varnish ? new MeshPhysicalMaterial({ ...params, clearcoat: varnish, clearcoatRoughness: 0.22 }) : new MeshStandardMaterial(params);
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
 * the normal map's strength.
 */
export function useSurface(name: SurfaceName, repeat: [number, number] = [1, 1], relief = 1): Surface {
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
      t.needsUpdate = true;
      return t;
    };
    const [map, normal, rough] = files;
    return { name, map: copy(map), normalMap: copy(normal), roughnessMap: copy(rough), normalScale: new Vector2(relief, relief) };
  }, [name, files, loaded, rx, ry, relief]);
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
