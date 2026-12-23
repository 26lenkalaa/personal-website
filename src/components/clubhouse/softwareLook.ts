import { CanvasTexture, Color, MeshMatcapMaterial, SRGBColorSpace, type MeshStandardMaterial } from "three";

/**
 * Metal without a GPU. The software path draws every surface as Lambert
 * (Scene.tsx, toLambert), which has no reflections, so gold and silver came
 * out as flat beige: the Golden Ball a beige blob, the silver cups beige, the
 * bench legs and door frames cream. Here a metal is drawn as a matcap
 * instead: a small painted sphere of the room as polished metal would mirror
 * it (warm ceiling lights above, cream walls, the navy wainscot and carpet
 * below), looked up by the surface's angle to the camera. It needs no lights,
 * no environment map and no extra pass, so it costs less per pixel than the
 * Lambert it replaces, and it turns with the view like a real reflection.
 *
 * Colour maps (engraved plaques, the CVC shield), alpha, normal maps and the
 * sharper-lettering patch (crispMaps) carry over. Emissive or light-mapped
 * metals, which a matcap can't show, stay Lambert.
 */

/** Whether the software path should draw this material as matcap metal. */
export function isSoftMetal(m: MeshStandardMaterial) {
  return m.metalness >= 0.5 && !m.emissiveMap && !m.lightMap && m.emissive.getHex() === 0;
}

type Finish = "gold" | "silver";
const SIZE = 128;
const looks = new Map<string, CanvasTexture>();

// linear 0..1 -> sRGB byte
const byte = (x: number) => {
  const c = Math.min(1, Math.max(0, x));
  return Math.round(255 * (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055));
};
const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => v + (b[i] - v) * t);

// The room, as a direction sees it (linear RGB): the room's own colours.
const CEILING = [0.36, 0.33, 0.28];
const LIGHT = [1.5, 1.42, 1.24];
const WALL = [0.3, 0.27, 0.22];
const WAINSCOT = [0.07, 0.066, 0.078];
const FLOOR = [0.05, 0.05, 0.056];

/**
 * What a mirror pointing along `r` (view space: x right, y up, z back towards
 * the camera) reflects. `soft` widens every edge and highlight, for satin
 * finishes. The station cameras all look a little down at their subject, so
 * the horizon sits below the middle: a face square to the camera mirrors the
 * walls, and only faces turned well down mirror the carpet.
 */
function room(rx: number, ry: number, rz: number, soft: number): number[] {
  const w = 0.05 + soft * 0.2;
  // the carpet, with a pool of downlight on it in front
  let c = FLOOR.map((v, i) => v + 0.06 * [1, 0.93, 0.82][i] * smooth(-0.7, -0.92, ry) * smooth(-0.3, 0.5, rz));
  // the lockers' navy and timber below the dado rail, cream wall above it, ceiling over
  c = mix(c, WAINSCOT, smooth(-0.62 - w, -0.52 + w, ry));
  c = mix(c, WALL, smooth(-0.42 - w * 0.5, -0.34 + w * 0.5, ry));
  c = mix(c, CEILING, smooth(0.5 - w, 0.64 + w, ry));
  // the light strip overhead, up and to the left (the key), and a downlight to the right
  const strip = smooth(0.8 - w, 0.88 + w * 0.3, ry) * smooth(0.55 + w, -0.1, rx) * smooth(-0.9, -0.55, rx);
  const down = smooth(0.84 - w, 0.92, ry) * smooth(0.2 - w, 0.42, rx) * smooth(0.7 + w, 0.5, rx);
  // tall bright panels to either side (the cove lights), which run down a cylinder as a highlight
  const sides = smooth(-0.66 + w, -0.8, rx) * 0.6 + smooth(0.7 - w, 0.84, rx) * 0.4;
  const band = smooth(-0.6 - w, -0.45, ry) * smooth(0.55 + w, 0.4, ry);
  c = mix(c, LIGHT, Math.max(strip, down * 0.85, sides * band * 0.7));
  // a soft window of light in front, up and to the left, mirrored back by faces turned to the camera
  const key = Math.max(0, -0.42 * rx + 0.5 * ry + 0.76 * rz);
  const glint = Math.pow(key, soft ? 9 : 26) * (soft ? 0.7 : 1.1);
  c = c.map((v, i) => v + glint * LIGHT[i]);
  // darker where the surface turns away (the room's shadowed corners, the bench's underside)
  const turn = smooth(-0.2, -0.95, rz) * 0.4;
  return c.map((v) => v * (1 - turn));
}

/** Polished gold: deep brown where it mirrors the dark, amber in the middle, pale gold in the lights. */
function gilt(c: number[]) {
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  const amber = [1.0, 0.62, 0.2].map((v) => v * Math.min(l, 1) * 1.15 + 0.01 * v);
  return mix(amber, [1.2, 1.04, 0.7].map((v) => v * Math.min(l, 1.4)), smooth(0.55, 1.5, l) * 0.65);
}

/** A matcap of the room as `finish` metal, polished or satin. */
function matcap(finish: Finish, satin: boolean) {
  const key = `${finish}:${satin}`;
  let tex = looks.get(key);
  if (tex) return tex;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = SIZE;
  const ctx = canvas.getContext("2d")!;
  const img = ctx.createImageData(SIZE, SIZE);
  for (let j = 0; j < SIZE; j++) {
    for (let i = 0; i < SIZE; i++) {
      // the sphere's normal at this pixel (top of the canvas is up), clamped to the rim outside it
      let nx = ((i + 0.5) / SIZE) * 2 - 1;
      let ny = 1 - ((j + 0.5) / SIZE) * 2;
      const d = Math.hypot(nx, ny);
      if (d > 1) {
        nx /= d;
        ny /= d;
      }
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      // the eye's ray (0, 0, -1) mirrored about the normal
      let c = room(2 * nz * nx, 2 * nz * ny, 2 * nz * nz - 1, satin ? 1 : 0);
      if (finish === "gold") c = gilt(c);
      else c = c.map((v, k) => v * [0.97, 0.985, 1.0][k]);
      const p = (j * SIZE + i) * 4;
      img.data[p] = byte(c[0]);
      img.data[p + 1] = byte(c[1]);
      img.data[p + 2] = byte(c[2]);
      img.data[p + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  looks.set(key, tex);
  return tex;
}

const lum = (c: Color) => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
// the reference metals the matcaps are painted for (linear): polished gold and chrome
const GOLD_LUM = 0.62;
const SILVER_LUM = 0.82;

/**
 * The software path's stand-in for a metal MeshStandardMaterial: the same
 * maps, transparency and patches, coloured by a matcap. Gold-coloured metals
 * (gold, brass, pyrite) get the gold matcap at their own brightness; the rest
 * (silver, chrome, steel, aluminium) a neutral one, tinted by their colour.
 */
export function softMetal(m: MeshStandardMaterial) {
  const c = m.color;
  const golden = c.r > c.b * 1.6 && c.r >= c.g;
  const satin = m.roughness >= 0.3;
  let color: Color;
  let finish: Finish = "silver";
  if (m.map) {
    // the map carries the colour (a brass plate's gradient, the shield's engraving)
    color = c.clone();
  } else if (golden) {
    finish = "gold";
    color = new Color(1, 1, 1).multiplyScalar(Math.min(1.2, Math.max(0.45, lum(c) / GOLD_LUM)));
  } else {
    const k = 1 / SILVER_LUM;
    color = new Color(Math.min(1.2, c.r * k), Math.min(1.2, c.g * k), Math.min(1.2, c.b * k));
  }
  const out = new MeshMatcapMaterial({
    name: m.name,
    color,
    matcap: matcap(finish, satin),
    map: m.map,
    alphaMap: m.alphaMap,
    normalMap: m.normalMap,
    normalMapType: m.normalMapType,
    normalScale: m.normalScale.clone(),
    alphaTest: m.alphaTest,
    transparent: m.transparent,
    opacity: m.opacity,
    side: m.side,
    vertexColors: m.vertexColors,
    flatShading: m.flatShading,
    fog: m.fog,
    toneMapped: m.toneMapped,
    depthWrite: m.depthWrite,
    depthTest: m.depthTest,
    blending: m.blending,
    polygonOffset: m.polygonOffset,
    polygonOffsetFactor: m.polygonOffsetFactor,
    polygonOffsetUnits: m.polygonOffsetUnits,
  });
  // keep the sharper-lettering patch (crispMaps): it rewrites map_fragment, which the matcap shader uses too
  out.onBeforeCompile = m.onBeforeCompile;
  out.customProgramCacheKey = m.customProgramCacheKey;
  return out;
}
