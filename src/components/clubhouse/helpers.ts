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

/** A seeded random so procedural textures look the same on every load. */
export function rng(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/** Procedural wood grain: long wavy streaks over a warm base. */
export function useWoodTexture(base = C.wood, repeat: [number, number] = [1, 1], seed = 7) {
  return useCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const r = rng(seed);
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 140; i++) {
        const y0 = r() * h;
        const amp = 2 + r() * 6;
        const freq = 0.004 + r() * 0.01;
        const dark = r() < 0.6;
        ctx.strokeStyle = dark ? `rgba(40,22,10,${0.05 + r() * 0.12})` : `rgba(255,230,200,${0.03 + r() * 0.06})`;
        ctx.lineWidth = 0.6 + r() * 2.2;
        ctx.beginPath();
        for (let x = 0; x <= w; x += 8) {
          const y = y0 + Math.sin(x * freq + i) * amp + Math.sin(x * freq * 3.1) * amp * 0.3;
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
      // a couple of knots
      for (let k = 0; k < 2; k++) {
        const x = r() * w;
        const y = r() * h;
        for (let j = 6; j > 0; j--) {
          ctx.strokeStyle = `rgba(50,28,12,${0.06 * j})`;
          ctx.beginPath();
          ctx.ellipse(x, y, j * 5, j * 2, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      }
    },
    repeat,
  );
}

/** Soft plaster: a pale base with fine mottling. */
export function usePlasterTexture(base: string, repeat: [number, number]) {
  return useCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const r = rng(3);
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 900; i++) {
        const x = r() * w;
        const y = r() * h;
        const rad = 4 + r() * 22;
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        const light = r() < 0.5;
        g.addColorStop(0, light ? "rgba(255,255,255,0.022)" : "rgba(10,20,50,0.022)");
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
      }
    },
    repeat,
  );
}

/** A vertical fade from light to transparent, for fake light washes and glows. */
export function useGlowTexture() {
  return useCanvasTexture(64, 256, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "rgba(255,255,255,1)");
    g.addColorStop(0.35, "rgba(255,255,255,0.25)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
}
