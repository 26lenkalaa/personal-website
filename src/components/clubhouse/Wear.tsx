"use client";

import { assetUrl } from "@/lib/assets";
import { drawCrestBadge } from "@/lib/crest";
import { useLoader } from "@react-three/fiber";
import { useMemo } from "react";
import { AdditiveBlending, BufferGeometry, CanvasTexture, Color, Float32BufferAttribute, MultiplyBlending, NoColorSpace, RepeatWrapping, SRGBColorSpace, type Texture } from "three";
import { rng, useCanvasTexture } from "./helpers";
import { LIGHTMAP_DIR, LIGHTMAPS, lightmapIntensity } from "./lightmaps";
import { LightmapLoader } from "./loaders";
import { LOOK } from "./looks";
import { ROOM } from "./Room";
import { tintFor, useSurface } from "./surfaces";

/**
 * The room in use rather than fresh from the showroom: soft contact shadows
 * that settle the furniture and the loose kit onto the floor, and what's
 * woven into the carpet (the club-navy border and the crest in the middle),
 * plus the bench LED's glow on the pile. The floor itself stays pristine; the
 * wear is on the kit (muddy boots).
 */

let blob: CanvasTexture | null = null;
/** A soft-edged dark rectangle: darkest in the middle, feathered to nothing. */
function getBlob() {
  if (!blob) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d")!;
    // only the blurred shadow of a rectangle drawn far off-canvas lands here
    ctx.shadowColor = "rgba(0,0,0,1)";
    ctx.shadowBlur = 46;
    ctx.shadowOffsetX = 1000;
    ctx.fillStyle = "#000";
    ctx.fillRect(56 - 1000, 56, 144, 144);
    blob = new CanvasTexture(c);
    blob.colorSpace = SRGBColorSpace;
  }
  return blob;
}

/** A contact shadow on the floor: centre, footprint (w x d, metres), turn and strength. */
function Contact({ x, z, w, d, ry = 0, opacity = 0.4 }: { x: number; z: number; w: number; d: number; ry?: number; opacity?: number }) {
  return (
    <mesh position={[x, 0.006, z]} rotation={[-Math.PI / 2, 0, ry]} renderOrder={2}>
      {/* the texture's rectangle fills the middle 56% of it, so pad the plane to match */}
      <planeGeometry args={[w / 0.56, d / 0.56]} />
      <meshBasicMaterial map={getBlob()} transparent opacity={opacity} depthWrite={false} polygonOffset polygonOffsetFactor={-3} />
    </mesh>
  );
}

/**
 * Small contact shadows as one mesh (one draw), for kit standing on the floor:
 * each [x, z, w, d, turn] is a footprint in the parent's floor coordinates
 * (w across, d along the turned direction, in metres).
 */
export function ContactShadows({ spots, opacity = 0.5 }: { spots: [number, number, number, number, number][]; opacity?: number }) {
  const geometry = useMemo(() => {
    const pos: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    spots.forEach(([x, z, w, d, ry], i) => {
      // padded like Contact's plane: the texture's rectangle fills the middle 56%
      const hw = w / 0.56 / 2;
      const hd = d / 0.56 / 2;
      const c = Math.cos(ry);
      const s = Math.sin(ry);
      // near-left, near-right, far-right, far-left, facing up
      for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
        const lx = (u * 2 - 1) * hw;
        const lz = (1 - v * 2) * hd;
        pos.push(x + lx * c + lz * s, 0, z - lx * s + lz * c);
        uv.push(u, v);
      }
      const k = i * 4;
      index.push(k, k + 1, k + 2, k, k + 2, k + 3);
    });
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    g.setAttribute("normal", new Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
    g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    return g;
  }, [spots]);
  return (
    <mesh geometry={geometry} position-y={0.006} renderOrder={2} raycast={() => null}>
      <meshBasicMaterial map={getBlob()} transparent opacity={opacity} depthWrite={false} polygonOffset polygonOffsetFactor={-3} />
    </mesh>
  );
}

// Carpet tiles are 50 cm per repeat of the photographed pile, as on the floor.
const PILE = 0.5;
const DEPTH = ROOM.FRONT - ROOM.BACK;

/**
 * Flat rectangles on the floor (x0, x1, z0, z1 in metres), with the carpet's
 * pile laid in world space (uv) and the floor's own baked light map's layout
 * (uv1), so whatever is woven in sits under exactly the same light as the
 * carpet around it. With `picture`, uv instead spans each rectangle 0-1.
 */
function floorRects(rects: [number, number, number, number][], picture = false) {
  const pos: number[] = [];
  const uv: number[] = [];
  const uv1: number[] = [];
  const index: number[] = [];
  rects.forEach(([x0, x1, z0, z1], i) => {
    // corners: near-left, near-right, far-right, far-left (near = larger z), facing up
    const corners: [number, number, number, number][] = [
      [x0, z1, 0, 0],
      [x1, z1, 1, 0],
      [x1, z0, 1, 1],
      [x0, z0, 0, 1],
    ];
    for (const [x, z, u, v] of corners) {
      pos.push(x, 0, z);
      if (picture) uv.push(u, v);
      else uv.push(x / PILE, -z / PILE);
      // the floor plane's own UVs: u across the width, v from the front wall back
      uv1.push((x + ROOM.HALF) / (ROOM.HALF * 2), (ROOM.FRONT - z) / DEPTH);
    }
    const k = i * 4;
    index.push(k, k + 1, k + 2, k, k + 2, k + 3);
  });
  const g = new BufferGeometry();
  g.setAttribute("position", new Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new Float32BufferAttribute(pos.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3));
  g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
  g.setAttribute("uv1", new Float32BufferAttribute(uv1, 2));
  g.setIndex(index);
  return g;
}

/** The floor's baked light, read through the second UV layout (shares the floor's image and GPU copy). */
function useFloorLight(): Texture {
  const urls = useMemo(() => LIGHTMAPS.map((n) => assetUrl(`${LIGHTMAP_DIR}/${n}.webp`)), []);
  const list = useLoader(LightmapLoader, urls);
  return useMemo(() => {
    const t = list[LIGHTMAPS.indexOf("shell-floor")].clone();
    t.channel = 1;
    return t;
  }, [list]);
}

// The floor's baked light brightens the carpet's charcoal tint to the grey it
// reads as on screen (CARPET_SEEN). Colours woven into it (the border) are scaled by the same ratio, so they read as their true colour
// beside it instead of washed out.
const CARPET_SEEN = new Color("#6c6d70");
const LIT = new Color(LOOK.floorTint ?? "#2b2d31").g / CARPET_SEEN.g;

// Club navy, as the border band should read under the room's light.
const BAND_NAVY = "#132257";
// Inset from the side walls, and the line across the back: in front of the
// bench run and the cabinet (0.5 m from the back wall it would be hidden under them).
const BAND = { width: 0.25, side: 0.5, back: ROOM.BACK + 1.42 };

/** The navy border inlaid in the carpet, following the room: the same pile in club navy. */
function CarpetBorder({ light }: { light: Texture }) {
  const pile = useSurface("carpet");
  const tint = useMemo(() => tintFor("carpet", BAND_NAVY).multiplyScalar(LIT), []);
  const geometry = useMemo(() => {
    const { width: w, side, back } = BAND;
    const xo = ROOM.HALF - side;
    const xi = xo - w;
    const front = ROOM.FRONT - side;
    return floorRects([
      // back line, between the side lines
      [-xi, xi, back, back + w],
      // the side lines, from the back line to the front of the room
      [-xo, -xi, back, front],
      [xi, xo, back, front],
      // front line (behind the overview camera, closing the loop)
      [-xi, xi, front - w, front],
    ]);
  }, []);
  return (
    <mesh geometry={geometry} position-y={0.002}>
      <meshBasicMaterial map={pile.map} color={tint} lightMap={light} lightMapIntensity={lightmapIntensity("shell-floor")} polygonOffset polygonOffsetFactor={-1} />
    </mesh>
  );
}

// The club crest woven into the carpet, centred in the open floor between the
// bench and the overview camera: about 2 m across, the size a club lays its
// centre-of-the-room crest, and big enough to anchor the overview's foreground
// (the old 1.6 m one left a band of bare carpet under it); still in muted dyes,
// so it sits in the carpet rather than shouting.
const CREST = { width: 2.0, z: 0.85 };
// dyed a shade darker than full brightness: muted, so it reads as tufted pile, not a decal
const CREST_DYE = 0.42;

/**
 * The club crest woven into the carpet (navy shield, gold rim and reeds, the
 * initials' banner) in muted dyes, lit by the floor's baked light. The pile
 * (CarpetPile) runs over it like the rest of the carpet, so it reads as an
 * inlaid carpet crest rather than a sticker.
 */
// The crest is seen from the room view at a low, grazing angle, which squashed
// it into a wide, flat badge; like a logo painted on a pitch for the broadcast
// camera, it's laid out stretched front to back so it reads in proportion.
const CREST_STRETCH = 1.3;
function FloorCrest({ light }: { light: Texture }) {
  const h = CREST.width * 1.2 * CREST_STRETCH;
  const texture = useCanvasTexture(1000, Math.round(1200 * CREST_STRETCH), (ctx, w, ch) => {
    const serif = getComputedStyle(document.documentElement).getPropertyValue("--font-cormorant").trim() || "Georgia, serif";
    ctx.scale(1, CREST_STRETCH);
    drawCrestBadge(ctx, w / 2, ch / 2 / CREST_STRETCH, w * 0.985, {
      font: serif,
      colours: { shield: "#18234a", field: "#1e2a55", edge: "#a88d5e", reed: "#ad9262", letters: "#c4ad80", light: "#c2a774", deep: "#7c6238" },
    });
  });
  const geometry = useMemo(
    () => floorRects([[-CREST.width / 2, CREST.width / 2, CREST.z - h / 2, CREST.z + h / 2]], true),
    [h],
  );
  return (
    <mesh geometry={geometry} position-y={0.003} renderOrder={0}>
      <meshBasicMaterial
        map={texture}
        color={[LIT * CREST_DYE, LIT * CREST_DYE, LIT * CREST_DYE]}
        lightMap={light}
        lightMapIntensity={lightmapIntensity("shell-floor")}
        transparent
        depthWrite={false}
        polygonOffset
        polygonOffsetFactor={-2}
      />
    </mesh>
  );
}

// The pile layer's average darkening (its two maps', 0.84 x 0.95); the floor's
// tint in looks.ts is set brighter to make up for it.
const PILE_MEAN = 0.84;

/**
 * The carpet as laid in a club dressing room: 50 cm tiles, each turned a
 * quarter from its neighbours (the usual way commercial carpet tiles go down),
 * so the pile catches the light differently tile to tile in a soft
 * checkerboard you can read from across the room. Each tile is the
 * photographed loop pile, a little more pronounced, with the fine ribs of a
 * linear-loop weave running one way, and the faintest seam at its edges.
 * Drawn as a multiplier covering 2 x 2 tiles (so its repeat is halved).
 */
const TILE_TONE = 0.018;
function makePileTexture(image: CanvasImageSource & { width: number; height: number }) {
  // drawn pixel by pixel once at load: phones get a quarter of the pixels, which
  // their screens can't tell apart at the floor's distance
  const tile = window.matchMedia("(pointer: coarse)").matches ? 256 : 512;
  const size = tile * 2;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  // the photo in each quarter, turned 90 degrees on alternate tiles
  for (let q = 0; q < 4; q++) {
    const qx = q % 2;
    const qy = Math.floor(q / 2);
    ctx.save();
    ctx.translate(qx * tile + tile / 2, qy * tile + tile / 2);
    if ((qx + qy) % 2) ctx.rotate(Math.PI / 2);
    ctx.drawImage(image, -tile / 2, -tile / 2, tile, tile);
    ctx.restore();
  }
  const img = ctx.getImageData(0, 0, size, size);
  const d = img.data;
  let sum = 0;
  for (let i = 0; i < d.length; i += 4) sum += d[i];
  const mean = sum / (d.length / 4);
  const values = new Float32Array(size * size);
  let total = 0;
  const RIBS = 22; // per tile: about 2.3 cm apart (the sine below is in tile fractions, so any size works)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const k = y * size + x;
      const qx = x < tile ? 0 : 1;
      const qy = y < tile ? 0 : 1;
      const turned = (qx + qy) % 2 === 1;
      const lx = x - qx * tile;
      const ly = y - qy * tile;
      // loops a little more pronounced than the photo, which averaged out flat from across the room
      let v = 1 + 1.4 * ((d[k * 4] - mean) / mean);
      // the weave's ribs, across the tile one way or the other
      const along = turned ? lx : ly;
      v *= 1 + 0.07 * Math.sin((along / tile) * RIBS * Math.PI * 2);
      // the quarter-turned tiles read a shade lighter and darker
      v *= turned ? 1 + TILE_TONE : 1 - TILE_TONE;
      // a faint seam where tiles butt together
      const edge = Math.min(lx, ly, tile - 1 - lx, tile - 1 - ly);
      if (edge < 2) v *= 0.9;
      values[k] = v;
      total += v;
    }
  }
  const scale = PILE_MEAN / 0.95 / (total / values.length);
  for (let k = 0; k < values.length; k++) {
    const v = Math.round(Math.min(1, Math.max(0, values[k] * scale)) * 255);
    d[k * 4] = d[k * 4 + 1] = d[k * 4 + 2] = v;
    d[k * 4 + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const t = new CanvasTexture(c);
  t.colorSpace = NoColorSpace;
  t.wrapS = t.wrapT = RepeatWrapping;
  // the floor's UVs count tiles; this map holds two by two
  t.repeat.set(0.5, 0.5);
  t.anisotropy = 16;
  return t;
}

/** Broad, soft unevenness across the whole carpet (traffic, pile lying different ways): about 0.85-1. */
function makeMottleTexture() {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "rgb(242,242,242)";
  ctx.fillRect(0, 0, size, size);
  const r = rng(11);
  for (let i = 0; i < 70; i++) {
    const x = r() * size;
    const y = r() * size;
    const rad = 8 + r() * 30;
    const dark = r() < 0.6;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const a = 0.05 + r() * 0.07;
    g.addColorStop(0, dark ? `rgba(160,160,160,${a})` : `rgba(255,255,255,${a})`);
    g.addColorStop(1, "rgba(128,128,128,0)");
    ctx.fillStyle = g;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
  }
  // worn a touch lighter in the walkway down the middle, from the door to the bench
  const lane = ctx.createLinearGradient(0, 0, size, 0);
  lane.addColorStop(0.3, "rgba(255,255,255,0)");
  lane.addColorStop(0.5, "rgba(255,255,255,0.06)");
  lane.addColorStop(0.7, "rgba(255,255,255,0)");
  ctx.fillStyle = lane;
  ctx.fillRect(0, 0, size, size);
  const t = new CanvasTexture(c);
  t.colorSpace = NoColorSpace;
  return t;
}

/**
 * The carpet's pile and its unevenness, multiplied over the whole floor (and
 * the border woven into it) in one pass: the photographed loops
 * made a little more pronounced, and broad soft variation, so it reads as
 * real fitted carpet up close and from the overview, matte, with no sheen.
 */
function CarpetPile() {
  const pile = useSurface("carpet");
  const maps = useMemo(() => {
    const image = pile.map?.image as (CanvasImageSource & { width: number; height: number }) | undefined;
    // a placeholder map (the photo failed to load) has no drawable image: no pile layer
    if (!image || !(image instanceof ImageBitmap || image instanceof HTMLImageElement || image instanceof HTMLCanvasElement)) return null;
    const mottle = makeMottleTexture();
    mottle.channel = 1;
    return { pile: makePileTexture(image), mottle };
  }, [pile]);
  const geometry = useMemo(() => floorRects([[-ROOM.HALF, ROOM.HALF, ROOM.BACK, ROOM.FRONT]]), []);
  if (!maps) return null;
  return (
    <mesh geometry={geometry} position-y={0.004} renderOrder={1}>
      <meshBasicMaterial
        map={maps.pile}
        aoMap={maps.mottle}
        aoMapIntensity={1}
        transparent
        premultipliedAlpha
        blending={MultiplyBlending}
        depthWrite={false}
        fog={false}
        polygonOffset
        polygonOffsetFactor={-3}
      />
    </mesh>
  );
}

/** The soft club-blue glow the bench's LED strip throws onto the carpet at its foot. */
function BenchGlow() {
  const glow = useCanvasTexture(
    256,
    128,
    (ctx, w, h) => {
      // brightest at the bench's foot (the top edge, the far side), fading out into the room
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "rgba(255,255,255,0.0)");
      g.addColorStop(0.18, "rgba(255,255,255,1)");
      g.addColorStop(0.45, "rgba(255,255,255,0.45)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      // feathered at the ends of the bench
      ctx.globalCompositeOperation = "destination-in";
      const e = ctx.createLinearGradient(0, 0, w, 0);
      e.addColorStop(0, "rgba(0,0,0,0)");
      e.addColorStop(0.06, "rgba(0,0,0,1)");
      e.addColorStop(0.94, "rgba(0,0,0,1)");
      e.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = e;
      ctx.fillRect(0, 0, w, h);
    },
    undefined,
    1,
  );
  // the bench's front edge is about 1.1 m out from the back wall: the glow starts just under it
  const z0 = ROOM.BACK + 1.0;
  const depth = 0.8;
  return (
    <mesh position={[0, 0.007, z0 + depth / 2]} rotation-x={-Math.PI / 2} renderOrder={3}>
      <planeGeometry args={[5.0, depth]} />
      <meshBasicMaterial map={glow} color="#4f7bff" transparent opacity={0.26} blending={AdditiveBlending} depthWrite={false} />
    </mesh>
  );
}

/**
 * The shape of the light on the carpet: brighter pools under the main spot and
 * the wall downlights, falling off between them and into the corners and the
 * front of the room, so the floor isn't one even grey (multiplied over the
 * baked light, so it only ever darkens; the pools are where it lets the light through).
 */
const POOLS: [number, number, number][] = [
  // x, z, radius (m)
  [0, 0.6, 3.0],
  [0, -2.6, 2.2],
  [3.75, -3.4, 1.3],
  [-3.6, -2.2, 1.4],
  [3.6, -0.8, 1.3],
  ...[-1, 1].flatMap((s) => [-3.2, -1.2, 0.8, 2.8].map((z) => [s * 4.15, z, 1.0] as [number, number, number])),
];
const SHADE = 0.74;
// where the shade at the front of the room starts and where it's deepest (z, m)
const FRONT_SHADE = [1.2, 4.2];
function LightShape() {
  const W = ROOM.HALF * 2;
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    const w = (c.width = 256);
    const h = (c.height = Math.round((256 * DEPTH) / W));
    const ctx = c.getContext("2d")!;
    {
      const px = w / W;
      const v = Math.round(255 * SHADE);
      ctx.fillStyle = `rgb(${v},${v},${v})`;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "lighter";
      for (const [x, z, r] of POOLS) {
        const cx = (x + ROOM.HALF) * px;
        const cy = (z - ROOM.BACK) * px;
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * px);
        const add = 255 - v;
        g.addColorStop(0, `rgba(${add},${add},${add},1)`);
        g.addColorStop(0.45, `rgba(${add},${add},${add},0.6)`);
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      }
      // the front of the room, nearest the lens, falls into shade: the
      // overview's foreground recedes and the eye goes to the lit bench run
      ctx.globalCompositeOperation = "multiply";
      const f = ctx.createLinearGradient(0, (FRONT_SHADE[0] - ROOM.BACK) * px, 0, (FRONT_SHADE[1] - ROOM.BACK) * px);
      f.addColorStop(0, "#ffffff");
      f.addColorStop(1, "#a8a8a8");
      ctx.fillStyle = f;
      ctx.fillRect(0, 0, w, h);
    }
    const t = new CanvasTexture(c);
    // the grey levels are the shade factors themselves, not sRGB colours
    t.colorSpace = NoColorSpace;
    return t;
  }, [W]);
  return (
    <mesh position={[0, 0.0065, (ROOM.BACK + ROOM.FRONT) / 2]} rotation-x={-Math.PI / 2} renderOrder={4}>
      <planeGeometry args={[W, DEPTH]} />
      <meshBasicMaterial map={tex} transparent premultipliedAlpha blending={MultiplyBlending} depthWrite={false} toneMapped={false} fog={false} polygonOffset polygonOffsetFactor={-4} />
    </mesh>
  );
}

export function Wear() {
  const lockersZ = ROOM.BACK + 0.25 + 0.06;
  const light = useFloorLight();
  return (
    <>
      <CarpetBorder light={light} />
      <FloorCrest light={light} />
      {/* the pile only on carpet: on the polished floor it would hide the reflection */}
      {LOOK.floor !== "polished" && <CarpetPile />}
      <BenchGlow />
      <LightShape />
      {/* the locker run and the bench in front of it */}
      <Contact x={0} z={lockersZ + 0.05} w={4.8} d={0.6} opacity={0.52} />
      <Contact x={0} z={lockersZ + 0.55} w={4.75} d={0.5} opacity={0.45} />
      {/* trophy cabinet */}
      <Contact x={3.75} z={lockersZ} w={1.55} d={0.55} opacity={0.63} />
      {/* boot-room wall */}
      <Contact x={-4.3} z={-2.2} w={1.85} d={0.48} ry={Math.PI / 2 - 0.25} opacity={0.63} />
      {/* tactics board's castors */}
      <Contact x={4.35} z={-1.3} w={1.9} d={0.55} ry={-(Math.PI / 2 - 0.25)} opacity={0.33} />
    </>
  );
}
