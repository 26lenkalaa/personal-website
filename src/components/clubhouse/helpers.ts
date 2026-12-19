import { useMemo } from "react";
import { CanvasTexture, SRGBColorSpace } from "three";

export const C = {
  kit: "#ff4a1c",
  chalk: "#f3efe4",
  wall: "#1a2336",
  wallLow: "#121a2a",
  floor: "#11161f",
  metal: "#26324a",
  metalDark: "#1b2437",
  wood: "#6b4528",
  woodDark: "#3a2618",
  gold: "#e9b44c",
  turf: "#2fa35b",
  marker: "#2851c9",
};

/** Reads a next/font CSS variable so canvas text uses the same fonts as the page. */
export function cssFont(variable: string, fallback: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return v || fallback;
}
export const display = () => cssFont("--font-anton", "Impact, sans-serif");
export const body = () => cssFont("--font-barlow", "Helvetica, sans-serif");
export const mono = () => cssFont("--font-jetbrains", "Menlo, monospace");

/** Draws once into a 2D canvas and returns it as a texture. */
export function useCanvasTexture(
  width: number,
  height: number,
  draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void,
) {
  // Drawn once per mount: draw functions only read static content, so `draw`
  // is deliberately left out of the deps.
  return useMemo(() => {
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d")!;
    draw(ctx, width, height);
    const tex = new CanvasTexture(canvas);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
    return tex;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, height]);
}
