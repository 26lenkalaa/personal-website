import { usePath } from "@/lib/usePath";
import { isSoftwareRenderer } from "@/lib/renderTier";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { CanvasTexture, MathUtils, RepeatWrapping, SRGBColorSpace } from "three";
import { TYPE, type Type } from "./looks";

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
/** Canvas font string for one of the room's lettering roles (TYPE in looks.ts). */
export const face = (role: keyof Type, size: number) => {
  const f = TYPE[role];
  return `${f.weight} ${size}px ${cssFont(f.family, "Helvetica, sans-serif")}`;
};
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
