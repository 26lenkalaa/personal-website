import { useFrame } from "@react-three/fiber";
import { usePathname } from "next/navigation";
import { useMemo, useRef } from "react";
import { CanvasTexture, MathUtils, RepeatWrapping, SRGBColorSpace } from "three";

export const C = {
  navy: "#132257",
  navyDeep: "#0c1636",
  navySoft: "#24357a",
  lily: "#f5f7fb",
  wall: "#b4bfd2",
  floor: "#262e3f",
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

/** Draws once into a 2D canvas and returns it as a texture. */
export function useCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
  repeat?: [number, number],
) {
  // Drawn once per mount: draw functions only read static content.
  return useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    draw(ctx, width, height);
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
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
  const pathname = usePathname();
  return pathname === href || pathname.startsWith(href + "/");
}

/**
 * A number that eases from 0 to 1 while `on` is true and back when it's false.
 * Read `.current` inside useFrame to drive animations.
 */
export function useEased(on: boolean, speed = 4) {
  const v = useRef(0);
  useFrame((_, dt) => {
    v.current = MathUtils.damp(v.current, on ? 1 : 0, speed, Math.min(dt, 0.05));
  });
  return v;
}

/** Smoothstep for nicer-looking eased motion. */
export const smooth = (t: number) => t * t * (3 - 2 * t);
