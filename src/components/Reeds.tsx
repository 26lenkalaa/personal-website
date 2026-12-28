"use client";

import { useEffect, useRef } from "react";

/**
 * A stand of reeds bending in the wind, one of them in blue: "man is but a
 * thinking reed", the line my first post is about. Drawn by rule, not from a
 * picture: each reed is a stem whose bend grows with the square of its height,
 * a few long blades, and a plume that trails downwind.
 *
 * The pointer stirs them as it passes. With reduced motion they stand still.
 * Decoration only, so it's hidden from assistive tech, and it stops drawing
 * while it's off screen.
 */

type Reed = { x: number; h: number; lean: number; flex: number; phase: number; layer: 0 | 1 | 2; blades: { at: number; side: 1 | -1; len: number }[]; plume: { at: number; turn: number; len: number }[]; chosen?: boolean };

const INK = ["#262b35", "#535c6b", "#a4adbb"] as const; // far, middle, near: white fading into the black
const CHOSEN = { stem: "#3f8cff", plume: "#6cabff" };

/** A small seeded random, so the stand is the same one on every visit. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

/** A plume's strands: loose and uneven, longest a third of the way up, thinning to the tip. */
function feather(r: () => number, strands: number) {
  return Array.from({ length: strands }, (_, i) => {
    const k = (i + r()) / strands;
    return { at: 0.76 + 0.24 * k, turn: (r() - 0.42) * 1.5 * (1 - k * 0.55), len: (0.05 + 0.06 * Math.sin(Math.PI * (0.18 + k * 0.72))) * (0.6 + r() * 0.6) };
  });
}

/** The reeds for a canvas this size, growing from `from` to its right edge. */
function plant(width: number, height: number, from: number): Reed[] {
  const r = seeded(19);
  const span = width - from;
  const tallest = Math.min(height * 0.86, 470);
  const count = Math.round(Math.min(64, Math.max(26, span / 11)));
  const reeds: Reed[] = [];
  for (let i = 0; i < count; i++) {
    const u = (i + r() * 0.9) / count; // spread evenly, with some jitter
    const layer = (i % 3) as 0 | 1 | 2;
    // the stand rises from its near edge, so it doesn't start as a wall
    const rise = 0.34 + 0.66 * Math.min(1, u * 1.9);
    reeds.push({
      x: from + u * span,
      h: tallest * rise * (0.62 + r() * 0.34),
      lean: 0.03 + r() * 0.07,
      flex: 0.1 + r() * 0.08,
      phase: r() * Math.PI * 2,
      layer,
      blades: Array.from({ length: 2 + Math.floor(r() * 3) }, (_, k) => ({
        at: 0.16 + k * 0.15 + r() * 0.08,
        side: r() < 0.62 ? 1 : -1,
        len: 0.2 + r() * 0.16,
      })),
      plume: feather(r, 26),
    });
  }
  reeds.push({
    x: from + span * 0.4,
    h: tallest,
    lean: 0.05,
    flex: 0.12,
    phase: 0.6,
    layer: 2,
    chosen: true,
    plume: feather(r, 84),
    blades: [
      { at: 0.2, side: 1, len: 0.27 },
      { at: 0.36, side: -1, len: 0.24 },
      { at: 0.52, side: 1, len: 0.2 },
    ],
  });
  return reeds.sort((a, b) => a.layer - b.layer);
}

function drawReed(ctx: CanvasRenderingContext2D, reed: Reed, ground: number, wind: number) {
  const { x, h, chosen } = reed;
  const bend = reed.lean + reed.flex * wind;
  // a point on the stem: s from 0 (the ground) to 1 (the tip)
  const at = (s: number): [number, number] => [x + bend * h * s * s * 1.6, ground - h * s * (1 - bend * bend * s * 0.9)];
  const ink = chosen ? CHOSEN.stem : INK[reed.layer];
  const weight = (chosen ? 2.6 : 1.1 + reed.layer * 0.45) * Math.min(1, h / 260 + 0.25);

  ctx.strokeStyle = ink;
  ctx.fillStyle = ink;
  ctx.lineCap = "round";

  ctx.beginPath();
  ctx.moveTo(...at(0));
  for (let i = 1; i <= 12; i++) ctx.lineTo(...at(i / 12));
  ctx.lineWidth = weight;
  ctx.stroke();

  // blades: long, narrow, arching out and drooping at the end
  for (const b of reed.blades) {
    const [bx, by] = at(b.at);
    const len = b.len * h;
    const out = b.side * len * 0.62 + bend * len * 1.5;
    const tipX = bx + out;
    const tipY = by - len * 0.52;
    const midX = bx + out * 0.3;
    const midY = by - len * 0.62;
    const thick = weight * 1.5;
    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(midX - thick, midY - thick * 0.4, tipX, tipY);
    ctx.quadraticCurveTo(midX + thick, midY + thick, bx, by);
    ctx.fill();
  }

  // the plume: fine strands lying close along the stem, their ends drooping downwind
  ctx.strokeStyle = chosen ? CHOSEN.plume : ink;
  ctx.lineWidth = (chosen ? 0.95 : 0.65 + reed.layer * 0.12) * (h < 200 ? 0.62 : 1); // finer on a short (phone's) reed, or they clump
  ctx.beginPath();
  const [ax, ay] = at(0.86);
  const [tx, ty] = at(1);
  const along = Math.atan2(ty - ay, tx - ax);
  for (const f of reed.plume) {
    const [px, py] = at(f.at);
    const long = f.len * h;
    const a = along + f.turn;
    const mx = px + Math.cos(a) * long * 0.6;
    const my = py + Math.sin(a) * long * 0.6;
    ctx.moveTo(px, py);
    ctx.quadraticCurveTo(mx, my, mx + Math.cos(a) * long * 0.35 + (0.12 + wind * 0.3) * long, my + Math.sin(a) * long * 0.2 + long * 0.12);
  }
  ctx.stroke();
}

export function Reeds({ className = "" }: { className?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;
    const still = window.matchMedia("(prefers-reduced-motion: reduce)");
    let reeds: Reed[] = [];
    let width = 0;
    let height = 0;
    let frame = 0;
    let onScreen = true;
    // a push from the pointer: where, how hard, fading
    const stir = { x: 0, push: 0, last: 0 };

    const draw = (ms: number) => {
      const t = still.matches ? 4 : ms / 1000;
      ctx.clearRect(0, 0, width, height);
      for (const reed of reeds) {
        // a slow swell crossing the stand, each reed a little out of step
        const swell = 0.42 + 0.34 * Math.sin(t * 0.7 - reed.x * 0.0055) + 0.12 * Math.sin(t * 1.9 + reed.phase);
        const near = Math.exp(-(((reed.x - stir.x) / 130) ** 2));
        drawReed(ctx, reed, height, swell + stir.push * near);
      }
      stir.push *= 0.965;
    };
    const loop = (ms: number) => {
      draw(ms);
      frame = requestAnimationFrame(loop);
    };
    const start = () => {
      cancelAnimationFrame(frame);
      if (still.matches || !onScreen || document.hidden) draw(performance.now());
      else frame = requestAnimationFrame(loop);
    };

    const fit = () => {
      const box = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = box.width;
      height = box.height;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // beside the text where there's room for both, else across the width
      const text = canvas.parentElement?.querySelector("[data-intro-text]")?.getBoundingClientRect();
      const beside = text && getComputedStyle(canvas).position === "absolute";
      reeds = plant(width, height, beside ? text.right - box.left + 28 : -6);
      start();
    };

    const stirred = (e: PointerEvent) => {
      const box = canvas.getBoundingClientRect();
      if (e.clientY > box.bottom) return;
      stir.x = e.clientX - box.left;
      stir.push = Math.max(-1.1, Math.min(1.1, stir.push + e.movementX * 0.012));
    };

    const size = new ResizeObserver(fit);
    size.observe(canvas);
    const seen = new IntersectionObserver(([entry]) => {
      onScreen = entry.isIntersecting;
      start();
    });
    seen.observe(canvas);
    window.addEventListener("pointermove", stirred, { passive: true });
    document.addEventListener("visibilitychange", start);
    still.addEventListener("change", start);
    return () => {
      cancelAnimationFrame(frame);
      size.disconnect();
      seen.disconnect();
      window.removeEventListener("pointermove", stirred);
      document.removeEventListener("visibilitychange", start);
      still.removeEventListener("change", start);
    };
  }, []);

  return <canvas ref={ref} aria-hidden className={`pointer-events-none ${className}`} />;
}
