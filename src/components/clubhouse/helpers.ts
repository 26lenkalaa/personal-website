import { usePath } from "@/lib/usePath";
import { isSoftwareRenderer } from "@/lib/renderTier";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { CanvasTexture, MathUtils, RepeatWrapping, SRGBColorSpace } from "three";

export const C = {
  navy: "#132257",
  navyDeep: "#0c1636",
  navySoft: "#24357a",
  lily: "#f5f7fb",
  wall: "#b4bfd2",
  floor: "#2b3245",
  ceiling: "#2a3452",
  wood: "#9a7652",
  woodDark: "#4a3524",
  gold: "#c9a55a",
  sky: "#7fb2ff",
  steel: "#aeb6c4",
  grass: "#3cae63",
  marker: "#1d3aa0",
};

function cssFont(variable: string, fallback: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return v || fallback;
}
/** Canvas font strings using the page's fonts. */
export const display = (size: number, weight = 800) =>
  `${weight} ${size}px ${cssFont("--font-archivo", "Helvetica, sans-serif")}`;
export const text = (size: number, weight = 500) =>
  `${weight} ${size}px ${cssFont("--font-inter", "Helvetica, sans-serif")}`;

// Lettered textures are drawn at a multiple of their nominal size so text stays
// crisp up close and on high-density screens. Phones get a smaller boost.
const PHONE = typeof window !== "undefined" && window.matchMedia("(max-width: 767px)").matches;
const SHARP = PHONE ? 1.25 : 2;
// Phones render at 2x at most, so a canvas drawn finer than that only costs
// graphics memory; they also get a smaller size cap.
const MAX_SCALE = PHONE ? 2 : Infinity;
const MAX_SIDE = PHONE ? 2048 : 3072;
// Without a GPU every texel is uploaded and mipmapped on the CPU: draw at 1x.
const limits = () => (isSoftwareRenderer() ? { scale: 1, side: 1024 } : { scale: MAX_SCALE, side: MAX_SIDE });
// Phones, and software renderers, get the smaller procedural patterns.
const small = () => PHONE || isSoftwareRenderer();

/**
 * Draws once into a 2D canvas and returns it as a texture. Draw functions work
 * in nominal (width x height) units; the canvas itself is `scale` times larger.
 * Repeating patterns default to scale 1, everything else to the sharp scale.
 */
export function useCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeat?: [number, number],
  scale?: number,
) {
  // Drawn once per mount: draw functions only read static content.
  return useMemo(() => {
    const wanted = scale ?? (repeat ? 1 : SHARP);
    const s = Math.min(wanted, limits().scale, limits().side / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * s);
    canvas.height = Math.round(height * s);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(canvas.width / width, canvas.height / height);
    draw(ctx, width, height);
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 16;
    if (repeat) {
      tex.wrapS = tex.wrapT = RepeatWrapping;
      tex.repeat.set(...repeat);
    }
    return tex;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height]);
}

const patternCache = new Map<string, CanvasTexture>();

/**
 * Draws a repeating pattern once per key and shares it: every caller gets a
 * clone (same image, so one GPU upload) with its own repeat.
 */
function useSharedPattern(
  key: string,
  size: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeat: [number, number],
) {
  const [rx, ry] = repeat;
  return useMemo(() => {
    let base = patternCache.get(key);
    if (!base) {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = size;
      draw(canvas.getContext("2d")!, size, size);
      base = new CanvasTexture(canvas);
      base.colorSpace = SRGBColorSpace;
      base.anisotropy = 16;
      base.wrapS = base.wrapT = RepeatWrapping;
      patternCache.set(key, base);
    }
    const tex = base.clone();
    tex.repeat.set(rx, ry);
    return tex;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, size, rx, ry]);
}

/** True while the current page belongs to `href` (or one of its sub-pages). */
export function useIsAt(href: string) {
  const pathname = usePath();
  return pathname === href || pathname.startsWith(href + "/");
}

/**
 * A number that eases from 0 to 1 while `on` is true and back when it's false.
 * Read `.current` inside useFrame to drive animations.
 */
export function useEased(on: boolean, speed = 4) {
  const v = useRef(0);
  useFrame((_, dt) => {
    // With reduced motion, objects jump straight to where they're going.
    v.current = prefersReducedMotion() ? (on ? 1 : 0) : MathUtils.damp(v.current, on ? 1 : 0, speed, Math.min(dt, 0.05));
  });
  return v;
}

/** The visitor's "reduce motion" setting. */
export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** Smoothstep for nicer-looking eased motion. */
export const smooth = (t: number) => t * t * (3 - 2 * t);

/**
 * Ease-out with a small overshoot, so objects settle with a little bounce
 * instead of gliding to a stop (the curve behind cubic-bezier(.34,1.56,.64,1)).
 */
export const springOut = (t: number) => {
  const c1 = 1.3;
  const c3 = c1 + 1;
  return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2;
};

/** A seeded random so procedural textures look the same on every load. */
export function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Like useCanvasTexture, but for a greyscale mask (alphaMap, aoMap...): the
 * values are used as they are, not decoded as sRGB colour. Lettering drawn as
 * a mask filters cleanly (a transparent colour texture bleeds black into its
 * edges as it is filtered, which makes small text look muddy).
 */
export function useCanvasMask(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  scale = SHARP,
) {
  return useMemo(() => {
    const s = Math.min(scale, limits().scale, limits().side / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * s);
    canvas.height = Math.round(height * s);
    const ctx = canvas.getContext("2d")!;
    ctx.scale(canvas.width / width, canvas.height / height);
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, width, height);
    draw(ctx, width, height);
    const tex = new CanvasTexture(canvas);
    tex.anisotropy = 16;
    return tex;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height]);
}

/** "#rrggbb" nudged lighter (d > 0) or darker (d < 0), as an rgba() string. */
function shade(hex: string, d: number, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v + d)));
  return `rgba(${c((n >> 16) & 255)},${c((n >> 8) & 255)},${c(n & 255)},${alpha})`;
}

/**
 * Fills many tiny rects in a few batched paths, one per alpha step, lighter and
 * darker than `base` by the same amount so the average tone doesn't move.
 */
function speckle(
  ctx: CanvasRenderingContext2D,
  r: () => number,
  base: string,
  count: number,
  delta: number,
  maxAlpha: number,
  size: (r: () => number) => [number, number],
  w: number,
  h: number,
) {
  const steps = 4;
  for (const sign of [1, -1]) {
    for (let k = 0; k < steps; k++) {
      ctx.fillStyle = shade(base, sign * delta, (maxAlpha * (k + 1)) / steps);
      ctx.beginPath();
      for (let i = 0; i < count / (2 * steps); i++) {
        const [sw, sh] = size(r);
        ctx.rect(r() * w, r() * h, sw, sh);
      }
      ctx.fill();
    }
  }
}

const woodCache = new Map<string, CanvasTexture>();

/**
 * Draws a wood texture: grain along u, so it needs far more detail across (v)
 * than along. Broad growth bands, fine grain lines and pores all follow one
 * smooth wander, so the figure flows together like real flat-sawn boards.
 * Every period is whole, so it tiles in both directions.
 */
function drawWood(base: string, seed: number) {
  const W = small() ? 512 : 1024;
  const H = small() ? 1024 : 2048;
  const s = W / 1024;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const r = rng(seed);
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, W, H);
  const TAU = Math.PI * 2;
  const k1 = 1 + Math.floor(r() * 2);
  const k2 = 3 + Math.floor(r() * 3);
  const m1 = 1 + Math.floor(r() * 3);
  const p1 = r() * TAU;
  const p2 = r() * TAU;
  const a1 = H * (0.006 + r() * 0.006);
  const a2 = H * 0.0018;
  const wander = (x: number, y: number) =>
    a1 * Math.sin((TAU * k1 * x) / W + p1 + (TAU * m1 * y) / H) + a2 * Math.sin((TAU * k2 * x) / W + p2 + (TAU * y) / H);
  const step = 16 * s;
  const margin = a1 + a2 + 40 * s;
  // one polyline per streak, bucketed by style so each bucket is a single stroke() call
  const streaks = (n: number, style: () => [string, number], jitter: number) => {
    const buckets = new Map<string, number[]>();
    for (let i = 0; i < n; i++) {
      const [colour, width] = style();
      const key = `${colour}|${width.toFixed(1)}`;
      const ys = buckets.get(key) ?? [];
      ys.push(r() * H, r() * TAU, jitter * (0.3 + r()));
      buckets.set(key, ys);
    }
    for (const [key, ys] of buckets) {
      const [colour, width] = key.split("|");
      ctx.strokeStyle = colour;
      ctx.lineWidth = Number(width) * s;
      ctx.beginPath();
      for (let j = 0; j < ys.length; j += 3) {
        const [y0, ph, amp] = [ys[j], ys[j + 1], ys[j + 2]];
        for (const off of y0 < margin ? [0, H] : y0 > H - margin ? [0, -H] : [0]) {
          for (let x = 0; x <= W; x += step) {
            const y = y0 + off + wander(x, y0) + amp * Math.sin((TAU * 2 * x) / W + ph);
            if (x === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
          }
        }
      }
      ctx.stroke();
    }
  };
  const pick = <T,>(xs: T[]) => xs[Math.floor(r() * xs.length)];
  // broad growth bands: the figure you see from across the room
  streaks(46, () => [r() < 0.5 ? shade(base, 26, pick([0.05, 0.08])) : shade(base, -30, pick([0.06, 0.1])), pick([10, 18, 30, 44])], 6);
  // fine grain lines, mostly darker latewood
  streaks(small() ? 420 : 820, () => (r() < 0.68 ? [shade(base, -45, pick([0.07, 0.12, 0.18])), pick([0.8, 1.2, 1.8])] : [shade(base, 30, pick([0.06, 0.1])), pick([1, 1.6])]), 2.5);
  // pores: short dark dashes along the grain
  for (const alpha of [0.08, 0.14, 0.2]) {
    ctx.fillStyle = shade(base, -55, alpha);
    ctx.beginPath();
    for (let i = 0; i < (small() ? 1500 : 3200); i++) {
      const x = r() * W;
      const y0 = r() * H;
      ctx.rect(x, y0 + wander(x, y0), (3 + r() * 12) * s, (0.8 + r() * 0.8) * s);
    }
    ctx.fill();
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 16;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  return tex;
}

/**
 * Procedural wood grain (along u) over a warm base. Drawn once per colour and
 * seed at 1024x2048 (half on phones) and shared; each caller gets a clone with
 * its own repeat.
 */
export function useWoodTexture(base = C.wood, repeat: [number, number] = [1, 1], seed = 7) {
  const [rx, ry] = repeat;
  return useMemo(() => {
    const key = `${base}:${seed}`;
    let tex = woodCache.get(key);
    if (!tex) {
      tex = drawWood(base, seed);
      woodCache.set(key, tex);
    }
    const out = tex.clone();
    out.repeat.set(rx, ry);
    return out;
  }, [base, seed, rx, ry]);
}

/**
 * Painted plaster: soft trowel mottling and a fine roller stipple, lighter and
 * darker than the base by equal amounts so the wall's average tone is unchanged.
 */
export function usePlasterTexture(base: string, repeat: [number, number]) {
  return useSharedPattern(
    `plaster:${base}`,
    small() ? 512 : 1024,
    (ctx, w, h) => {
      const r = rng(3);
      const s = w / 1024;
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      // trowel mottling, a few centimetres across
      for (let i = 0; i < 700; i++) {
        const x = r() * w;
        const y = r() * h;
        const rad = (10 + r() * 50) * s;
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        const d = i % 2 ? 18 : -18;
        const a = 0.05 + r() * 0.05;
        g.addColorStop(0, shade(base, d, a));
        g.addColorStop(1, shade(base, d, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
      // roller stipple
      speckle(ctx, r, base, small() ? 9000 : 30000, 22, 0.14, (rr) => [(1 + rr() * 1.5) * s, (1 + rr() * 1.5) * s], w, h);
    },
    repeat,
  );
}

const shared: { glow?: CanvasTexture } = {};

function getGlowTexture() {
  if (!shared.glow) {
    const canvas = document.createElement("canvas");
    canvas.width = 32;
    canvas.height = 128;
    const ctx = canvas.getContext("2d")!;
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.35, "rgba(255,255,255,0.25)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 32, 128);
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    shared.glow = tex;
  }
  return shared.glow;
}

/** A vertical fade from light to transparent, for fake light washes and glows. Shared. */
export function useGlowTexture() {
  return useMemo(() => getGlowTexture(), []);
}
