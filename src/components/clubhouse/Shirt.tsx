"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { CanvasTexture, Color, DoubleSide, type Mesh, type MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, NoColorSpace, type Object3D, RepeatWrapping, ShaderChunk, SRGBColorSpace, Vector2, Vector3, type Texture } from "three";
import { assetUrl } from "@/lib/assets";
import { drawCrestBadge } from "@/lib/crest";
import { isSoftwareRenderer } from "@/lib/renderTier";
import { C, face, rng, useCanvasTexture, useEased, useIsAt } from "./helpers";
import { useGLB } from "./loaders";
import { crispOnCompile, preloadModel, useModel } from "./useModel";
import { Optional } from "./Optional";

const cormorantFamily = () => getComputedStyle(document.documentElement).getPropertyValue("--font-cormorant").trim() || "serif";
const barlowFamily = () => getComputedStyle(document.documentElement).getPropertyValue("--font-barlow").trim() || "sans-serif";

/** How far the neckline dips at the back and the front (canvas units; drape.py cuts the cloth to match). */
const BACK_DIP = 52;
const FRONT_DIP = 86;

/** Shirt silhouette: soft shoulders, set-in sleeves and a slightly curved hem. */
function outline(ctx: CanvasRenderingContext2D, side: "back" | "front") {
  const neckDip = side === "front" ? FRONT_DIP : BACK_DIP;
  ctx.beginPath();
  ctx.moveTo(184, 34);
  ctx.quadraticCurveTo(256, neckDip, 328, 34);
  ctx.quadraticCurveTo(390, 44, 428, 66);
  ctx.lineTo(500, 150);
  ctx.quadraticCurveTo(504, 160, 496, 168);
  ctx.lineTo(446, 222);
  ctx.quadraticCurveTo(438, 230, 430, 224);
  ctx.lineTo(398, 198);
  ctx.quadraticCurveTo(394, 380, 400, 566);
  ctx.quadraticCurveTo(256, 590, 112, 566);
  ctx.quadraticCurveTo(118, 380, 114, 198);
  ctx.lineTo(82, 224);
  ctx.quadraticCurveTo(74, 230, 66, 222);
  ctx.lineTo(16, 168);
  ctx.quadraticCurveTo(8, 160, 12, 150);
  ctx.lineTo(84, 66);
  ctx.quadraticCurveTo(122, 44, 184, 34);
  ctx.closePath();
}


/**
 * Kit-style numerals: tall and condensed, every number the same height,
 * navy with a thin white pinline inside a navy outline.
 */
export function drawKitNumber(
  ctx: CanvasRenderingContext2D,
  value: string,
  cx: number,
  cy: number,
  height: number,
  maxWidth: number,
  measure = false,
): number {
  ctx.save();
  ctx.fontStretch = "condensed";
  ctx.font = face("number", height * 1.38);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.letterSpacing = `${Math.round(height * 0.02)}px`;
  const m = ctx.measureText(value);
  const glyphH = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  // Fit to the box: same height for every number, squeezed if it's too wide.
  const sy = height / glyphH;
  const sx = Math.min(sy, maxWidth / m.width);
  if (measure) {
    ctx.restore();
    return m.width * sx;
  }
  ctx.translate(cx, cy);
  ctx.scale(sx, sy);
  const y = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
  ctx.lineJoin = "round";
  ctx.strokeStyle = C.navy;
  ctx.lineWidth = (height * 0.075) / sy;
  ctx.strokeText(value, 0, y);
  ctx.strokeStyle = C.lily;
  ctx.lineWidth = (height * 0.035) / sy;
  ctx.strokeText(value, 0, y);
  ctx.fillStyle = C.navy;
  ctx.fillText(value, 0, y);
  ctx.restore();
  return m.width * sx;
}

/**
 * The name across the shoulders, in the numbers' style: bold condensed
 * capitals, navy with a thin white pinline inside a navy outline. Every name
 * gets the same cap height; a long name loses tracking first, is narrowed by
 * at most 12% after that, and only shrinks if it still doesn't fit.
 */
export function drawKitName(
  ctx: CanvasRenderingContext2D,
  name: string,
  cx: number,
  cy: number,
  maxWidth: number,
  {
    capHeight = 48,
    tracking = 0.06,
    stretch = "condensed",
    pinline = true,
    measure = false,
  }: { capHeight?: number; tracking?: number; stretch?: CanvasFontStretch; pinline?: boolean; measure?: boolean } = {},
): number {
  ctx.save();
  const label = name.toUpperCase();
  // Setting the font resets the stretch, so it's always set second.
  const setFont = (size: number) => {
    ctx.font = face("kit", size);
    ctx.fontStretch = stretch;
  };
  setFont(100);
  const size = (capHeight * 100) / ctx.measureText("H").actualBoundingBoxAscent;
  setFont(size);
  // canvas adds the spacing after the last letter too; leave it out of the width
  const widthAt = (t: number) => {
    ctx.letterSpacing = `${t * size}px`;
    return ctx.measureText(label).width - t * size;
  };
  let t = tracking;
  let width = widthAt(t);
  while (width > maxWidth && t > 0) {
    t = Math.max(0, t - 0.01);
    width = widthAt(t);
  }
  const sx = Math.max(0.88, Math.min(1, maxWidth / width));
  const fit = Math.min(1, maxWidth / (width * sx));
  const drawn = width * sx * fit;
  if (measure) {
    ctx.restore();
    return drawn;
  }
  ctx.translate(cx, cy);
  ctx.scale(sx * fit, fit);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  // centre the capitals themselves on cy (and undo the trailing spacing's shift)
  const x = (t * size) / 2;
  const y = capHeight / 2;
  ctx.lineJoin = "round";
  ctx.strokeStyle = C.navy;
  if (pinline) {
    ctx.lineWidth = capHeight * 0.075;
    ctx.strokeText(label, x, y);
    ctx.strokeStyle = C.lily;
    ctx.lineWidth = capHeight * 0.035;
    ctx.strokeText(label, x, y);
  } else {
    // a navy edge only, which just makes the letters a touch bolder
    ctx.lineWidth = capHeight * 0.085;
    ctx.strokeText(label, x, y);
  }
  ctx.fillStyle = C.navy;
  ctx.fillText(label, x, y);
  ctx.restore();
  return drawn;
}

// The back's number is this tall; the name's capitals are 0.29 of it, as on
// real kits. The name sits just under the collar (its shadow ends at y = 66),
// a quarter of the way down to the number's top (y = 266), leaving a clear
// gap above the number.
const NUMBER_H = 192;

/** Warm off-white, like a washed kit, rather than a screen white. */
export const FABRIC = "#e8e7e3";
/**
 * The cloth's response over its drawn colour: a little under full, and a
 * little cool (see also WHITE).
 */
const CLOTH = new Color(0.88, 0.9, 0.94);
/**
 * How the white cloth itself responds, on top of CLOTH. Under the lockers'
 * warm spots (at the matchday exposure) the white kit came out far past the
 * top of the tone curve: its red channel sat at 255 over the whole shirt, so
 * every fold was flattened out and the white read as cream. Like the towel
 * and the bottles on the bench, it's drawn much darker than it reads, which
 * brings it back onto the curve: still a white kit, now with its folds' light
 * and shade, and a cool white rather than peach. Only the light colours are
 * scaled (by luminance), so the navy print and trims keep their depth.
 */
const WHITE = new Color(0.36, 0.415, 0.56);
const whiteGlsl = `vec3(${WHITE.r.toFixed(3)}, ${WHITE.g.toFixed(3)}, ${WHITE.b.toFixed(3)})`;

/**
 * A row of stitching: short thread dashes over the faint groove they pull
 * into the cloth. Thin enough to vanish from across the room (its mipmaps
 * average to a faint line), there when you're close.
 */
function stitch(ctx: CanvasRenderingContext2D, path: () => void, thread = "rgba(24,30,52,0.24)") {
  ctx.save();
  ctx.lineCap = "butt";
  ctx.strokeStyle = "rgba(24,30,52,0.06)";
  ctx.lineWidth = 3;
  ctx.beginPath();
  path();
  ctx.stroke();
  ctx.setLineDash([3.4, 2.2]);
  ctx.strokeStyle = thread;
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  path();
  ctx.stroke();
  ctx.restore();
}

let knit: HTMLCanvasElement | null = null;
/** A small tile of random speckle and slubs, made once and shared by every shirt. */
function knitPattern(ctx: CanvasRenderingContext2D) {
  if (!knit) {
    knit = document.createElement("canvas");
    knit.width = knit.height = 96;
    const k = knit.getContext("2d");
    if (!k) return null;
    const img = k.createImageData(96, 96);
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < img.data.length; i += 4) {
      const v = rand();
      const dark = v < 0.5;
      img.data[i] = img.data[i + 1] = img.data[i + 2] = dark ? 60 : 255;
      img.data[i + 3] = Math.round(Math.abs(v - 0.5) * 2 * 26);
    }
    k.putImageData(img, 0, 0);
  }
  const pattern = ctx.createPattern(knit, "repeat");
  // One speckle per texel: in the shirt's drawing units (scaled up 2-3.4x) each
  // speckle would otherwise be smeared over a 3x3 blob, which read as low-res mush.
  pattern?.setTransform(new DOMMatrix().scale(1 / ctx.getTransform().a));
  return pattern;
}
const NUMBER_Y = 362;
const NAME_Y = 66 + (NUMBER_Y - NUMBER_H / 2 - 66) * 0.25;

/**
 * The home kit's design, the same on all five shirts (and on the front of
 * mine): an original, art-led print in the club's cream, navy and warm gold,
 * bold enough to read across the room. Behind the names, numbers, crest and
 * sponsor it's washed back (quietZones), so the lettering stays perfectly clear.
 * Switch to compare:
 *   "canne"  reeds (the crest's three, the motto's "thinking reed"): big
 *            art-deco fronds and bulrushes sweeping up from the hem over one
 *            shoulder, in navy and gold linework
 *   "lago"   a lake's surface mapped: contour lines in navy and gold flowing
 *            across the body, crowding into a navy rise at the hem; navy sleeves
 *   "arco"   a navy band of slender Venetian arches with gold piping across the
 *            body, their reflections rippling below as on a canal; navy sleeves
 *   "reeds"  the quiet version: fine tonal reeds rising from the hem
 *   "none"   plain
 * Every option shares the trims: navy side panels with gold piping, navy
 * cuffs and collar tipped in gold.
 */
export type KitPattern = "canne" | "lago" | "arco" | "reeds" | "none";
// Arco won a three-reviewer panel 2-1 (fan and clarity reviewers; the art director
// preferred "lago") on 2026-12-23, refined with their notes. Others stay switchable.
export const KIT_PATTERN: KitPattern = "arco";

/** The tonal ink: a warm grey-brown that, laid thinly over the cream, reads as a darker cream. */
const INK = "112,98,70";
/** The kit's gold (piping, tipping, pinstripes): warm, a little deep so it holds against the cream. */
const KIT_GOLD = "#b5913f";

/** A stroke that tapers from `w0` to `w1` along a quadratic curve, drawn in short pieces. */
function taper(
  ctx: CanvasRenderingContext2D,
  [x0, y0]: [number, number],
  [cx, cy]: [number, number],
  [x1, y1]: [number, number],
  w0: number,
  w1: number,
  alpha: (y: number) => number,
  pieces = 10,
) {
  let px = x0, py = y0;
  for (let k = 1; k <= pieces; k++) {
    const t = k / pieces;
    const x = (1 - t) * (1 - t) * x0 + 2 * t * (1 - t) * cx + t * t * x1;
    const y = (1 - t) * (1 - t) * y0 + 2 * t * (1 - t) * cy + t * t * y1;
    ctx.strokeStyle = `rgba(${INK},${alpha((py + y) / 2).toFixed(3)})`;
    ctx.lineWidth = w0 + (w1 - w0) * (t - 0.5 / pieces);
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.lineTo(x, y);
    ctx.stroke();
    px = x;
    py = y;
  }
}

/** Reeds rising from the hem: stems, long leaves and a few bulrush heads, fading out by the shoulder blades. */
function drawReeds(ctx: CanvasRenderingContext2D) {
  const r = rng(19);
  ctx.save();
  ctx.lineCap = "round";
  // strongest at the hem, gone by the name
  const fade = (y: number) => {
    const t = Math.min(1, Math.max(0, (y - 200) / 360));
    return 0.3 * t * t * (3 - 2 * t);
  };
  const stems = 44;
  for (let i = 0; i < stems; i++) {
    const x0 = 64 + ((i + 0.15 + r() * 0.7) * 384) / stems;
    const h = 120 + Math.pow(r(), 1.4) * 250;
    const lean = (r() - 0.5) * 46;
    const top: [number, number] = [x0 + lean, 600 - h];
    const mid: [number, number] = [x0 + lean * 0.25 + (r() - 0.5) * 14, 600 - h * 0.55];
    taper(ctx, [x0, 604], mid, top, 2.3, 0.8, fade, 12);
    // a long leaf or two, curving out and drooping at the tip
    const leaves = r() < 0.75 ? 1 + Math.floor(r() * 2.2) : 0;
    for (let k = 0; k < leaves; k++) {
      const t = 0.18 + r() * 0.45;
      const sx = (1 - t) * (1 - t) * x0 + 2 * t * (1 - t) * mid[0] + t * t * top[0];
      const sy = (1 - t) * (1 - t) * 604 + 2 * t * (1 - t) * mid[1] + t * t * top[1];
      const dir = r() < 0.5 ? -1 : 1;
      const len = 40 + r() * 60;
      const end: [number, number] = [sx + dir * len * 0.62, sy - len * 0.5 + r() * 26];
      const ctrl: [number, number] = [sx + dir * len * 0.22, sy - len * 0.78];
      taper(ctx, [sx, sy], ctrl, end, 2.4, 0.5, fade, 8);
    }
    // a bulrush head on some of the tall ones, as on the crest
    if (h > 230 && r() < 0.5) {
      const ang = Math.atan2(top[0] - mid[0], mid[1] - top[1]);
      ctx.save();
      ctx.translate(top[0], top[1]);
      ctx.rotate(ang);
      ctx.fillStyle = `rgba(${INK},${(fade(top[1]) * 1.25).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(0, -11, 2.9, 11, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = ctx.fillStyle;
      ctx.lineWidth = 0.8;
      ctx.beginPath();
      ctx.moveTo(0, -22);
      ctx.lineTo(0, -31);
      ctx.stroke();
      ctx.restore();
    }
  }
  ctx.restore();
}

const NAVY_RGB = "19,34,87";
const GOLD_RGB = "181,145,63";

/**
 * Canne: three great reeds, as on the crest, sweeping up from the hem towards
 * one shoulder in the manner of an art-deco print: bold navy stems ending in
 * gold-edged bulrush heads, long gold leaves arcing off them, and a fan of
 * fine gold rays behind, like a 1920s sunburst. On the front it's mirrored,
 * so the heads rise clear of the crest.
 */
function drawCanne(ctx: CanvasRenderingContext2D, w: number, side: "back" | "front") {
  ctx.save();
  if (side === "front") {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
  }
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // the sunburst: fine gold rays fanning up from the hem's corner
  ctx.strokeStyle = `rgba(${GOLD_RGB},0.55)`;
  ctx.lineWidth = 1.5;
  for (let k = 0; k < 9; k++) {
    const a = (-28 - k * 6.5) * (Math.PI / 180);
    ctx.beginPath();
    ctx.moveTo(40, 640);
    ctx.lineTo(40 + Math.cos(a) * 760, 640 + Math.sin(a) * 760);
    ctx.stroke();
  }
  const at = (a: number[], c: number[], b: number[], t: number) => [
    (1 - t) * (1 - t) * a[0] + 2 * t * (1 - t) * c[0] + t * t * b[0],
    (1 - t) * (1 - t) * a[1] + 2 * t * (1 - t) * c[1] + t * t * b[1],
  ];
  const leaf = (x: number, y: number, ang: number, len: number, wid: number, fill: string) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(len * 0.5, -wid, len, 0);
    ctx.quadraticCurveTo(len * 0.5, wid * 0.35, 0, 0);
    ctx.fillStyle = fill;
    ctx.fill();
    // deco veins: two fine cream lines along the blade
    ctx.strokeStyle = "rgba(232,231,227,0.75)";
    ctx.lineWidth = 0.9;
    for (const o of [0.18, 0.42]) {
      ctx.beginPath();
      ctx.moveTo(len * 0.12, -wid * o * 0.6);
      ctx.quadraticCurveTo(len * 0.5, -wid * (o + 0.25), len * 0.88, -wid * o * 0.2);
      ctx.stroke();
    }
    ctx.restore();
  };
  // three reeds: [base, control, tip]
  const reeds: number[][][] = [
    [[92, 612], [150, 420], [300, 236]],
    [[128, 612], [210, 430], [362, 196]],
    [[166, 612], [280, 470], [424, 250]],
  ];
  // leaves behind the stems
  const leaves: [number, number, number, number, string][] = [
    [0, 0.34, -2.05, 150, `rgba(${GOLD_RGB},0.92)`],
    [0, 0.52, -0.62, 118, `rgba(${NAVY_RGB},0.85)`],
    [1, 0.3, -0.5, 160, `rgba(${GOLD_RGB},0.92)`],
    [1, 0.56, -1.95, 120, `rgba(${GOLD_RGB},0.85)`],
    [2, 0.38, -0.25, 130, `rgba(${NAVY_RGB},0.85)`],
    [2, 0.62, -1.15, 96, `rgba(${GOLD_RGB},0.92)`],
  ];
  for (const [ri, t, ang, len, fill] of leaves) {
    const [b, c, tip] = reeds[ri];
    const [x, y] = at(b, c, tip, t);
    leaf(x, y, ang, len, 15, fill);
  }
  for (const [b, c, tip] of reeds) {
    ctx.strokeStyle = C.navy;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(b[0], b[1]);
    ctx.quadraticCurveTo(c[0], c[1], tip[0], tip[1]);
    ctx.stroke();
    // a gold keyline beside each stem
    ctx.strokeStyle = KIT_GOLD;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(b[0] + 8, b[1]);
    ctx.quadraticCurveTo(c[0] + 8, c[1] + 3, tip[0] + 6, tip[1] + 7);
    ctx.stroke();
    // the bulrush head, carrying on up the stem's line
    const [x0, y0] = at(b, c, tip, 0.97);
    const ang = Math.atan2(tip[1] - y0, tip[0] - x0);
    ctx.save();
    ctx.translate(tip[0], tip[1]);
    ctx.rotate(ang);
    ctx.fillStyle = C.navy;
    ctx.beginPath();
    ctx.roundRect(4, -8, 74, 16, 8);
    ctx.fill();
    ctx.strokeStyle = KIT_GOLD;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.roundRect(8, -4.5, 66, 9, 4.5);
    ctx.stroke();
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(80, 0);
    ctx.lineTo(104, 0);
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
}

/**
 * Lago: the lake's surface as a contour map, its lines flowing across the body
 * and crowding towards the hem, navy with every fourth in gold, over a soft
 * navy rise from the hem, like deep water.
 */
function drawLago(ctx: CanvasRenderingContext2D, w: number) {
  ctx.save();
  const g = ctx.createLinearGradient(0, 600, 0, 300);
  g.addColorStop(0, `rgba(${NAVY_RGB},0.62)`);
  g.addColorStop(0.4, `rgba(${NAVY_RGB},0.2)`);
  g.addColorStop(1, `rgba(${NAVY_RGB},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 300, w, 300);
  ctx.lineCap = "round";
  // two basins the lines bend round, off centre
  const bend = (x: number, y: number) =>
    -22 * Math.exp(-((x - 150) ** 2 / 5200 + (y - 470) ** 2 / 9000)) + 18 * Math.exp(-((x - 372) ** 2 / 4200 + (y - 300) ** 2 / 7000));
  let y0 = 34;
  let k = 0;
  while (y0 < 640) {
    const u = Math.min(1, Math.max(0, (y0 - 30) / 560));
    const gold = k % 4 === 2;
    ctx.strokeStyle = gold ? `rgba(${GOLD_RGB},0.95)` : `rgba(${NAVY_RGB},${(0.42 + 0.4 * u).toFixed(3)})`;
    ctx.lineWidth = gold ? 2.8 : 1.5 + 0.9 * u;
    ctx.beginPath();
    for (let x = -6; x <= w + 6; x += 4) {
      const y = y0 + (5 + 9 * u) * Math.sin(x / 64 + k * 0.23 + 0.8) + 3.5 * Math.sin(x / 27 - k * 0.31) + bend(x, y0);
      if (x === -6) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();
    y0 += 17 - 10.5 * Math.pow(u, 0.9);
    k++;
  }
  ctx.restore();
}

/**
 * Arco: a navy band across the body, cut with a colonnade of slender pointed
 * Venetian arches, gold-piped, and below it their reflections, faint and
 * rippling, as on a canal at dusk.
 */
// Thinner than first drawn and set midway between the name and the number, so
// both keep clear air (the reviewers found the name cramped against it).
const ARCO_BAND = { top: 180, bottom: 233 };
function drawArco(ctx: CanvasRenderingContext2D, w: number) {
  const { top, bottom } = ARCO_BAND;
  const arch = (cx: number, base: number, hw: number, h: number, flip = 1) => {
    // a lancet: straight sides, then two arcs meeting in a point
    const spring = base - flip * h * 0.5;
    ctx.moveTo(cx - hw, base);
    ctx.lineTo(cx - hw, spring);
    ctx.quadraticCurveTo(cx - hw, spring - flip * h * 0.36, cx, base - flip * h);
    ctx.quadraticCurveTo(cx + hw, spring - flip * h * 0.36, cx + hw, spring);
    ctx.lineTo(cx + hw, base);
    ctx.closePath();
  };
  // fewer, wider arches: about seven across the back, so from the room they read
  // as arches rather than a row of teeth (and don't shimmer as the camera drifts)
  const step = 46;
  const xs: number[] = [];
  for (let x = w / 2 - step * 5; x <= w / 2 + step * 5; x += step) xs.push(x);
  ctx.save();
  // one faint reflection under the band, as on a canal at dusk (kept clear of the number)
  ctx.fillStyle = `rgba(${NAVY_RGB},0.09)`;
  for (const x of xs) {
    ctx.beginPath();
    arch(x + Math.sin(x * 0.05) * 2, bottom + 9, 10, 18, -1);
    ctx.fill();
  }
  // the band, then the arches cut out of it in cream, each piped in gold
  ctx.fillStyle = C.navy;
  ctx.fillRect(0, top, w, bottom - top);
  for (const x of xs) {
    ctx.beginPath();
    arch(x, bottom - 7, 13, 37);
    ctx.fillStyle = FABRIC;
    ctx.fill();
    ctx.strokeStyle = KIT_GOLD;
    ctx.lineWidth = 1.8;
    ctx.stroke();
  }
  // the columns between the arches are reeds: a slim gold stalk with its head,
  // after the three reeds of the club crest ("man is but a thinking reed")
  ctx.strokeStyle = KIT_GOLD;
  ctx.fillStyle = KIT_GOLD;
  ctx.lineWidth = 1.6;
  for (const x of xs.slice(0, -1)) {
    const px = x + step / 2;
    ctx.beginPath();
    ctx.moveTo(px, bottom - 4);
    ctx.lineTo(px, top + 16);
    ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(px, top + 11, 2.3, 6, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // gold piping along both edges
  ctx.fillRect(0, top - 5, w, 2.4);
  ctx.fillRect(0, bottom + 2.6, w, 2.4);
  ctx.restore();
}

/** The set-in sleeves (beyond the armhole line, as cut in drape.py), filled navy for the designs that have them. */
function navySleeves(ctx: CanvasRenderingContext2D, w: number) {
  ctx.save();
  ctx.fillStyle = C.navy;
  ctx.beginPath();
  ctx.moveTo(84, 66);
  ctx.lineTo(114, 198);
  ctx.lineTo(80, 260);
  ctx.lineTo(0, 260);
  ctx.lineTo(0, 0);
  ctx.lineTo(120, 0);
  ctx.closePath();
  ctx.moveTo(w - 84, 66);
  ctx.lineTo(w - 114, 198);
  ctx.lineTo(w - 80, 260);
  ctx.lineTo(w, 260);
  ctx.lineTo(w, 0);
  ctx.lineTo(w - 120, 0);
  ctx.closePath();
  ctx.fill();
  // gold piping down the armhole seam
  ctx.strokeStyle = KIT_GOLD;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(86, 62);
  ctx.lineTo(115, 199);
  ctx.moveTo(w - 86, 62);
  ctx.lineTo(w - 115, 199);
  ctx.stroke();
  ctx.restore();
}

/** Soft-edged cream panels behind the lettering, so the print reads perfectly on any design. */
function quietZones(ctx: CanvasRenderingContext2D, side: "back" | "front", strength: number) {
  const s = ctx.getTransform().a;
  const zones: [number, number, number, number][] =
    side === "back"
      ? [
          [96, 78, 320, 76], // the name
          [142, 264, 228, 206], // the number
        ]
      : [
          [146, 258, 220, 60], // the sponsor
          [crestAt()[0] - 48, crestAt()[1] - 48, 96, 96], // the crest
        ];
  ctx.save();
  ctx.globalAlpha = strength;
  ctx.fillStyle = FABRIC;
  // drawn far off the canvas with only their soft shadow falling here
  ctx.shadowColor = FABRIC;
  ctx.shadowBlur = 16 * s;
  ctx.shadowOffsetX = 4000 * s;
  for (const [x, y, w, h] of zones) {
    ctx.beginPath();
    ctx.roundRect(x - 4000, y, w, h, 18);
    ctx.fill();
  }
  ctx.restore();
}

function drawKitPattern(ctx: CanvasRenderingContext2D, w: number, side: "back" | "front", kind: KitPattern = KIT_PATTERN) {
  if (kind === "reeds") drawReeds(ctx);
  else if (kind === "canne") drawCanne(ctx, w, side);
  else if (kind === "lago") drawLago(ctx, w);
  else if (kind === "arco") drawArco(ctx, w);
  else {
    // fine tonal pinstripes, like the knit of a modern kit
    ctx.fillStyle = "rgba(19,34,87,0.025)";
    for (let x = 0; x < w; x += 10) ctx.fillRect(x, 0, 4, 600);
  }
  if (kind === "canne" || kind === "lago" || kind === "arco") quietZones(ctx, side, kind === "canne" ? 0.78 : 0.85);
  if (kind === "lago" || kind === "arco") navySleeves(ctx, w);
}

function drawShirt(
  ctx: CanvasRenderingContext2D,
  w: number,
  side: "back" | "front",
  number: number,
  name?: string,
) {
  // Base fabric: a touch off-white so it doesn't blow out under the lights.
  // Fill the whole canvas, not just the shirt, so nothing dark bleeds in at
  // the edges when the 3D shirt's texture is filtered.
  ctx.fillStyle = FABRIC;
  ctx.fillRect(0, 0, w, 600);
  outline(ctx, side);
  ctx.fill();

  // Everything else is clipped to the shirt.
  ctx.save();
  outline(ctx, side);
  ctx.clip();

  // a touch of tone top and bottom (the folds and the wrap round the sides are
  // in the simulated cloth itself now, so none are painted on)
  const v = ctx.createLinearGradient(0, 0, 0, 600);
  v.addColorStop(0, "rgba(19,34,87,0.04)");
  v.addColorStop(0.25, "rgba(19,34,87,0)");
  v.addColorStop(1, "rgba(19,34,87,0.05)");
  ctx.fillStyle = v;
  ctx.fillRect(0, 0, w, 600);
  // the kit's design
  drawKitPattern(ctx, w, side);
  // the knit's grain, so the white isn't a flat, perfect fill
  const grain = knitPattern(ctx);
  if (grain) {
    ctx.fillStyle = grain;
    ctx.fillRect(0, 0, w, 600);
  }
  // navy side panels from armpit to hem
  ctx.fillStyle = C.navy;
  ctx.globalAlpha = 0.9;
  ctx.beginPath();
  ctx.moveTo(114, 198);
  ctx.lineTo(126, 202);
  ctx.quadraticCurveTo(128, 380, 124, 580);
  ctx.lineTo(100, 580);
  ctx.closePath();
  ctx.fill();
  ctx.beginPath();
  ctx.moveTo(398, 198);
  ctx.lineTo(386, 202);
  ctx.quadraticCurveTo(384, 380, 388, 580);
  ctx.lineTo(412, 580);
  ctx.closePath();
  ctx.fill();
  ctx.globalAlpha = 1;
  // gold piping down the panels' inner edges
  ctx.strokeStyle = KIT_GOLD;
  ctx.lineWidth = 1.8;
  ctx.beginPath();
  ctx.moveTo(126.5, 202);
  ctx.quadraticCurveTo(128.5, 380, 124.5, 590);
  ctx.moveTo(385.5, 202);
  ctx.quadraticCurveTo(383.5, 380, 387.5, 590);
  ctx.stroke();

  // sleeve cuffs: navy band with a thin gold line
  for (const [x1, y1, x2, y2] of [
    [12, 158, 70, 222],
    [500, 158, 442, 222],
  ]) {
    ctx.lineCap = "round";
    ctx.strokeStyle = C.navy;
    ctx.lineWidth = 22;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.stroke();
    ctx.strokeStyle = KIT_GOLD;
    ctx.lineWidth = 2.6;
    const ox = x1 < 256 ? 10 : -10;
    ctx.beginPath();
    ctx.moveTo(x1 + ox, y1 - 6);
    ctx.lineTo(x2 + ox, y2 - 6);
    ctx.stroke();
  }

  // shoulder seams
  ctx.strokeStyle = "rgba(19,34,87,0.16)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(196, 40);
  ctx.quadraticCurveTo(140, 110, 116, 196);
  ctx.moveTo(316, 40);
  ctx.quadraticCurveTo(372, 110, 396, 196);
  ctx.stroke();

  // the stitching: a cover stitch beside the sleeve seams and the side panels,
  // a row just inside each ribbed cuff, and the hem's twin-needle rows
  stitch(ctx, () => {
    ctx.moveTo(200, 42);
    ctx.quadraticCurveTo(145, 112, 121, 197);
    ctx.moveTo(312, 42);
    ctx.quadraticCurveTo(367, 112, 391, 197);
  });
  stitch(ctx, () => {
    ctx.moveTo(130, 206);
    ctx.quadraticCurveTo(132, 380, 128, 580);
    ctx.moveTo(382, 206);
    ctx.quadraticCurveTo(380, 380, 384, 580);
  });
  stitch(ctx, () => {
    ctx.moveTo(484.3, 157.1);
    ctx.lineTo(434.3, 211.1);
    ctx.moveTo(27.7, 157.1);
    ctx.lineTo(77.7, 211.1);
  });
  for (const d of [9, 13.5]) {
    stitch(ctx, () => {
      ctx.moveTo(100, 566 - d);
      ctx.quadraticCurveTo(256, 590 - d, 412, 566 - d);
    });
  }
  ctx.restore();

  // collar: a slim navy band (the ribbed collar itself is modelled; this is
  // the print just under it), at the front a small V insert, with a shadow just inside
  const dip = side === "front" ? FRONT_DIP : BACK_DIP;
  const vee = side === "front" ? dip - 8 : dip;
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(10,18,50,0.2)";
  ctx.lineWidth = 6;
  ctx.beginPath();
  ctx.moveTo(190, 44);
  ctx.quadraticCurveTo(256, vee + 10, 322, 44);
  ctx.stroke();
  ctx.strokeStyle = C.navy;
  ctx.lineWidth = 9;
  ctx.beginPath();
  if (side === "front") {
    ctx.moveTo(184, 36);
    ctx.quadraticCurveTo(220, 44, 256, vee);
    ctx.quadraticCurveTo(292, 44, 328, 36);
  } else {
    ctx.moveTo(184, 36);
    ctx.quadraticCurveTo(256, dip, 328, 36);
  }
  ctx.stroke();
  // the collar's cover stitch, just below the ribbed band
  stitch(ctx, () => {
    if (side === "front") {
      ctx.moveTo(179, 42);
      ctx.quadraticCurveTo(218, 51, 256, vee + 8);
      ctx.quadraticCurveTo(294, 51, 333, 42);
    } else {
      ctx.moveTo(179, 43);
      ctx.quadraticCurveTo(256, dip + 9, 333, 43);
    }
  });

  if (side === "back") {
    const print = () => {
      if (name) drawKitName(ctx, name, w / 2, NAME_Y, 290, { capHeight: NUMBER_H * 0.29 });
      // Sized like a real kit: about a third of the back's height and at most ~70%
      // of the torso's width, so two-digit numbers keep clear of the side panels.
      drawKitNumber(ctx, String(number), w / 2, name ? NUMBER_Y : 340, NUMBER_H, 200);
    };
    print();
    // Mark the heat-pressed print in the texture's alpha (unused otherwise: the
    // shirt is opaque), so the shader can give it a vinyl's soft gloss against
    // the matte knit without a second texture (see fabricOnCompile).
    ctx.save();
    ctx.globalCompositeOperation = "destination-out";
    ctx.globalAlpha = 1 - PRINT_ALPHA;
    print();
    ctx.restore();
  } else {
    drawFrontCrest(ctx, CREST_THREAD);
    drawSponsor(ctx, w, C.navy);
  }
}

/**
 * The club crest over the heart (the wearer's left). The gold is drawn dark on
 * purpose. The About spotlight lifts this shirt so far that any bright colour
 * lands on the tone curve's shoulder and comes out the same cream as the
 * cloth: the pale gold the crest had melted into the shirt, so its rim and
 * reeds lost their edges and it read as a blob. An antique gold here renders
 * as a rich mid gold beside the off-white.
 */
const CREST_THREAD = { shield: "#0a1546", field: "#142572", edge: "#8a7330", reed: "#957d36", letters: "#b89c4c", light: "#a88f42", deep: "#5a4a1c" };
const CREST: [number, number, number] = [330, 170, 68];
/** Where the crest sits: on Arco it moves up a little, clear of the band of arches. */
function crestAt(): [number, number, number] {
  // a clear gap between the crest's point and the band's top piping
  return KIT_PATTERN === "arco" ? [CREST[0], ARCO_BAND.top - 52, CREST[2]] : CREST;
}
function drawFrontCrest(ctx: CanvasRenderingContext2D, colours: typeof CREST_THREAD, embroidered = true, grow = 1) {
  const [x, y, size] = crestAt();
  drawCrestBadge(ctx, x, y, size * grow, { font: cormorantFamily(), embroidered, colours });
}

/** The sponsor across the chest, heat-pressed: a bold, wide print. */
function drawSponsor(ctx: CanvasRenderingContext2D, w: number, fill: string) {
  ctx.save();
  ctx.fillStyle = fill;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // sized to fit the chest (clear of the navy side panels) instead of squeezed
  // by fillText's maxWidth, which thinned the strokes until they blurred at a distance
  const label = "EAST GRANBY";
  const spacing = 0.05;
  let size = 46;
  const fit = () => {
    ctx.font = `800 ${size}px ${barlowFamily()}`;
    ctx.letterSpacing = `${size * spacing}px`;
    return ctx.measureText(label).width - size * spacing;
  };
  // well inside the side panels (x 126-386), with a margin either side for the folds to take up
  while (fit() > 192 && size > 28) size -= 1;
  ctx.fillText(label, w / 2 + (size * spacing) / 2, 288);
  ctx.restore();
}

/**
 * How each shirt hangs: a blend between the two drapes settled in Blender
 * (see blender/agent-jerseys/drape.py), so the row isn't five copies of one
 * fold. Mine (19) hangs halfway between them: the blend that keeps the
 * sponsor and the crest clear of the folds (on a phone, a fold across the
 * sponsor swallowed a letter) when it turns round on About.
 */
const DRAPE: Record<number, number> = { 10: 0.7, 7: 0.3, 19: 0.5, 11: 0.95, 26: 0.1 };
const drapeOf = (number: number) => DRAPE[number] ?? ((number * 0.37) % 1);

/**
 * A white home shirt on its hanger, back facing +z. Most shirts hang with
 * their backs out, so only shirts that turn around (mine) get a front; the
 * rest stay light.
 */
export function Shirt({
  number,
  name,
  sharpness,
  front = false,
}: {
  /** paint the front too (crest and sponsor): only my shirt, which turns round */
  front?: boolean;
  number: number;
  name?: string;
  /** Texture scale; named shirts default to 2x so the lettering stays crisp. */
  sharpness?: number;
}) {
  const back = useCanvasTexture(512, 600, (ctx, w) => drawShirt(ctx, w, "back", number, name), undefined, sharpness ?? (name ? 2 : 1));
  return (
    <Optional>
      {front ? <FrontedShirt back={back} number={number} /> : <ShirtModel back={back} drape={drapeOf(number)} />}
    </Optional>
  );
}

/** My shirt: the back as usual, plus a printed front (crest and sponsor) for when it turns round. */
function FrontedShirt({ back, number }: { back: Texture; number: number }) {
  // Drawn finer than the backs (2048 px tall; phones get their smaller cap): the
  // crest and sponsor are seen close up on About, where the shirt turns to face you.
  const front = useCanvasTexture(512, 600, (ctx, w) => drawShirt(ctx, w, "front", number), undefined, 2048 / 600);
  return <ShirtModel back={back} front={front} drape={drapeOf(number)} />;
}

/** The printed name and number's alpha in the back's texture, and how glossy the print is. */
const PRINT_ALPHA = 0.6;
const PRINT_ROUGHNESS = 0.5;
/**
 * The knit's roughness: polyester kit fabric has a soft satin sheen, so the
 * spotlights lay broad, soft highlights along the folds' crests (never a glint).
 */
const CLOTH_ROUGHNESS = 0.6;
/**
 * How much the folds darken where they tuck in: drape.py bakes each drape's
 * ambient occlusion into the cloth's vertex colour (red for drape A, green for
 * B), and the shader mixes the two by the shirt's blend. It's what makes the
 * folds read as light and shadow even under a light straight from the front.
 */
const FOLD_SHADE = 1.9;

/** The inside of the shirt, seen through the collar and the sleeves: the bare cloth, a shade darker. */
const INSIDE = new Color(FABRIC).multiply(CLOTH).multiplyScalar(0.86);
const insideGlsl = `vec3(${INSIDE.r.toFixed(3)}, ${INSIDE.g.toFixed(3)}, ${INSIDE.b.toFixed(3)})`;

/**
 * The light from the strip under each locker's shelf, just above the shirt,
 * raking down the cloth (and a little from the room's side): the folds' upper
 * flanks, the shoulders and the tops of the sleeves catch it, their undersides
 * fall into shade. The room's spots light the shirts almost head on, which
 * leaves a drape's relief nearly invisible; this is what shows it. Measured
 * against the shirt hanging flat (facing the room), so it adds relief without
 * brightening or darkening the cloth overall; and on the drape's own surface,
 * not the knit's, whose fine relief it would only turn into noise. The same
 * strip leaves the hem a little dimmer than the shoulders (by the pattern's
 * height, so only on the printed sides, which have the map's coordinates).
 */
const RELIEF = 1.8;
const RELIEF_DIR = new Vector3(-0.3, 1, 0.12).normalize();
const HEM_SHADE = 0.86;
/**
 * And where the cloth turns away from the room (round the sides, under the
 * sleeves, into the deep folds), the cubicle's walls keep the light off it:
 * the shirt reads as a body of cloth with sides, not a flat print.
 */
const WRAP_SHADE = 0.7;
const RELIEF_GLSL = `
	{
		vec3 nWorld = ( vec4( clothNormal, 0.0 ) * viewMatrix ).xyz;
		diffuseColor.rgb *= clamp( 1.0 + ${RELIEF.toFixed(2)} * ( dot( nWorld, vec3( ${RELIEF_DIR.x.toFixed(3)}, ${RELIEF_DIR.y.toFixed(3)}, ${RELIEF_DIR.z.toFixed(3)} ) ) - ${RELIEF_DIR.z.toFixed(3)} ), 0.45, 1.35 );
		diffuseColor.rgb *= mix( 1.0, ${WRAP_SHADE.toFixed(2)}, pow( 1.0 - clamp( nWorld.z, 0.0, 1.0 ), 1.5 ) );
		#ifdef USE_MAP
			diffuseColor.rgb *= mix( 1.0, ${HEM_SHADE.toFixed(2)}, smoothstep( 0.2, 1.0, vMapUv.y ) );
		#endif
	}`;

/**
 * The cloth is one surface drawn from both sides, printed outside and plain
 * inside, rather than a second, inner copy of the whole shirt. On top of the
 * crisp lettering patch: the inner side shows the bare cloth's colour instead
 * of the print, and the print is a touch glossier than the knit.
 */
function fabricOnCompile(shader: { fragmentShader: string; uniforms: Record<string, { value: unknown }> }, drape: number) {
  crispOnCompile(shader);
  shader.uniforms.drapeB = { value: drape };
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nuniform float drapeB;")
    // the vertex colour isn't a colour: it's the folds' occlusion in each drape (see FOLD_SHADE)
    .replace(
      "#include <color_fragment>",
      `if ( ! gl_FrontFacing ) diffuseColor.rgb = ${insideGlsl};
	diffuseColor.rgb *= mix( vec3( 1.0 ), ${whiteGlsl}, smoothstep( 0.08, 0.55, dot( diffuseColor.rgb, vec3( 0.2126, 0.7152, 0.0722 ) ) ) );
	#if defined( USE_COLOR ) || defined( USE_COLOR_ALPHA )
		float foldOpen = mix( vColor.r, vColor.g, drapeB );
		diffuseColor.rgb *= clamp( 1.0 - ${FOLD_SHADE.toFixed(2)} * ( 1.0 - foldOpen ), 0.4, 1.0 );
	#endif`,
    )
    // the print (marked by its lower alpha in the map) is smoother than the cloth
    .replace(
      "#include <roughnessmap_fragment>",
      `#include <roughnessmap_fragment>\n\troughnessFactor = mix( ${PRINT_ROUGHNESS.toFixed(2)}, roughnessFactor, smoothstep( ${PRINT_ALPHA.toFixed(2)}, 1.0, diffuseColor.a ) );`,
    )
    // and the vinyl covers the knit, so none of its relief shows through it (its rows of loops,
    // caught in the print's sheen, banded the numbers with fine horizontal stripes). The chunk is
    // inlined here (includes aren't expanded yet when onBeforeCompile runs), which also lets
    // frontOnCompile add its knit to the line below.
    .replace(
      "#include <normal_fragment_maps>",
      "vec3 clothNormal = normal;\n" + ShaderChunk.normal_fragment_maps.replace(
        "mapN.xy *= normalScale;",
        `mapN.xy *= normalScale;\n\tmapN.xy *= smoothstep( ${PRINT_ALPHA.toFixed(2)}, 1.0, diffuseColor.a );`,
      ) + RELIEF_GLSL,
    );
}

let knitNormal: CanvasTexture | null = null;
/**
 * The polyester's knit, as a small repeating normal map: rows of tiny raised
 * loops, staggered like a pique. About 3 mm each, so it only shows up close;
 * further off its mipmaps average out to flat cloth (no shimmer).
 */
function getKnit() {
  if (knitNormal) return knitNormal;
  const N = 64;
  const cells = 8; // loops across the tile
  const height = (x: number, y: number) => {
    const cy = (y / N) * cells;
    const row = Math.floor(cy);
    const cx = (x / N) * cells + (row % 2) * 0.5;
    const fx = cx - Math.floor(cx) - 0.5;
    const fy = cy - row - 0.5;
    // a loop: a soft oval bump, slightly taller than wide
    return Math.max(0, 1 - (fx * fx) / 0.16 - (fy * fy) / 0.22);
  };
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(N, N);
  const wrap = (v: number) => (v + N) % N;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const dx = (height(wrap(x + 1), y) - height(wrap(x - 1), y)) * 1.2;
      const dy = (height(x, wrap(y + 1)) - height(x, wrap(y - 1))) * 1.2;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * N + x) * 4;
      img.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  knitNormal = new CanvasTexture(c);
  knitNormal.colorSpace = NoColorSpace;
  knitNormal.wrapS = knitNormal.wrapT = RepeatWrapping;
  // the pattern spans 0.66 x 0.77 m: loops about 3 mm apart
  knitNormal.repeat.set(0.66 / (0.003 * cells), 0.7734 / (0.003 * cells));
  knitNormal.anisotropy = 8;
  return knitNormal;
}

const KNIT_SCALE = 0.22;

/**
 * Polyester kit fabric's sheen: a soft, cool lustre that gathers where the
 * cloth turns away from you (the folds' flanks, the sides as they wrap round,
 * the sleeves' rolls), which is what tells knit fabric from paper. Only with a
 * GPU: without one the room's materials become plain Lambert anyway (Scene.tsx),
 * so the shirts start as the cheaper standard material there.
 */
const SHEEN = { sheen: 0.55, sheenRoughness: 0.42, sheenColor: new Color(0.62, 0.66, 0.74) };

/** The cloth's material: double-sided, shaded by its baked folds (vertex colour), with the knit's relief. */
function clothMaterial(params: { map?: Texture; color?: Color }) {
  const base = { ...params, roughness: CLOTH_ROUGHNESS, side: DoubleSide, vertexColors: true, normalMap: getKnit(), normalScale: new Vector2(KNIT_SCALE, KNIT_SCALE) };
  return isSoftwareRenderer() ? new MeshStandardMaterial(base) : new MeshPhysicalMaterial({ ...base, ...SHEEN });
}

/**
 * Printed kit fabric: satin-sheen polyester, its knit catching the light up
 * close, shaded in its folds. One shader for every shirt (three keys programs
 * on the callback's source, the same for all); only the drape blend differs.
 */
function kitFabric(source: Texture, drape: number) {
  const map = source.clone();
  map.flipY = false; // glTF UVs
  map.needsUpdate = true;
  const mat = clothMaterial({ map });
  mat.color.copy(CLOTH);
  mat.onBeforeCompile = (shader) => fabricOnCompile(shader, drape);
  return mat;
}

// The chest of my shirt's front, where the crest and sponsor are (canvas units):
// its relief and gloss maps cover just this, finely, and clamp to plain cloth
// outside it, rather than spending a full-size map on blank fabric.
const CHEST = { x: 100, y: 100, w: 312, h: 250 };

let frontSurface: { normalMap: CanvasTexture; roughnessMap: CanvasTexture } | null = null;
/**
 * What makes the front read as a real kit up close, under the About
 * spotlight: the crest is an embroidered patch standing proud of the cloth
 * (its merrowed border, then the field's stitches, then the gold thread
 * highest), with satin thread's soft shine; the sponsor is a thin heat-pressed
 * print, crisp-edged and a touch glossy against the matte knit.
 */
function getFrontSurface() {
  if (frontSurface) return frontSurface;
  const scale = isSoftwareRenderer() ? 1.5 : 3;
  const W = Math.round(CHEST.w * scale);
  const H = Math.round(CHEST.h * scale);
  const layer = (base: string, paint: (ctx: CanvasRenderingContext2D) => void, at = scale) => {
    const c = document.createElement("canvas");
    c.width = Math.round(CHEST.w * at);
    c.height = Math.round(CHEST.h * at);
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = base;
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.scale(at, at);
    ctx.translate(-CHEST.x, -CHEST.y);
    paint(ctx);
    return c;
  };
  const flat = (v: string) => ({ shield: v, field: v, edge: v, reed: v, letters: v, light: v, deep: v });
  const threads = (field: string, gold: string) => ({ ...flat(gold), shield: field, field });
  // heights, as grey: the patch's border, the field, the gold thread, the thin print
  const height = layer("#000", (ctx) => {
    drawFrontCrest(ctx, flat("#5a5a5a"), false, 1.07);
    drawFrontCrest(ctx, threads("#767676", "#d2d2d2"), false);
    drawSponsor(ctx, 512, "#383838");
  });
  // gloss, as roughness in the green channel: matte knit, satin thread, a
  // vinyl's soft sheen (no sharper: no glare); it needs less detail than the relief
  const rough = layer(
    "rgb(189,189,189)",
    (ctx) => {
      drawFrontCrest(ctx, flat("#a2a2a2"), false, 1.07);
      drawFrontCrest(ctx, threads("#979797", "#7c7c7c"), false);
      drawSponsor(ctx, 512, "#808080");
    },
    scale / 2,
  );
  // soften the relief's edges a little: thread and vinyl have rounded edges, not cliffs
  const soft = document.createElement("canvas");
  soft.width = W;
  soft.height = H;
  const sctx = soft.getContext("2d")!;
  sctx.filter = `blur(${(0.5 * scale).toFixed(2)}px)`;
  sctx.drawImage(height, 0, 0);
  const h = sctx.getImageData(0, 0, W, H).data;
  const nctx = height.getContext("2d")!;
  const out = nctx.createImageData(W, H);
  // 255 grey is about 1.2 mm of relief; a pixel here is 1.29 / scale mm
  const k = (1.2 / 255) / (1.29 / scale) / 2;
  const at = (x: number, y: number) => h[(Math.min(H - 1, Math.max(0, y)) * W + Math.min(W - 1, Math.max(0, x))) * 4];
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const dx = (at(x + 1, y) - at(x - 1, y)) * k;
      const dy = (at(x, y + 1) - at(x, y - 1)) * k;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * W + x) * 4;
      // +u is the canvas's right and +v its down (glTF UVs): tilt away from the rise
      out.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      out.data[i + 1] = ((-dy / len) * 0.5 + 0.5) * 255;
      out.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      out.data[i + 3] = 255;
    }
  nctx.setTransform(1, 0, 0, 1, 0, 0);
  nctx.putImageData(out, 0, 0);
  const tex = (c: HTMLCanvasElement) => {
    const t = new CanvasTexture(c);
    t.colorSpace = NoColorSpace;
    t.flipY = false; // glTF UVs
    // map the chest rectangle onto the panel's UVs; outside it the edge (plain cloth) repeats
    t.repeat.set(512 / CHEST.w, 600 / CHEST.h);
    t.offset.set(-CHEST.x / CHEST.w, -CHEST.y / CHEST.h);
    t.anisotropy = 8;
    return t;
  };
  frontSurface = { normalMap: tex(height), roughnessMap: tex(rough) };
  return frontSurface;
}

/**
 * The front's shader: the fabric's, plus the knit laid over the chest's
 * relief map (a material has one normal map, so the knit is added here).
 */
function frontOnCompile(shader: { fragmentShader: string; uniforms: Record<string, { value: unknown }> }, drape: number) {
  fabricOnCompile(shader, drape);
  shader.uniforms.knitMap = { value: getKnit() };
  shader.uniforms.knitRepeat = { value: getKnit().repeat };
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", "#include <common>\nuniform sampler2D knitMap;\nuniform vec2 knitRepeat;")
    .replace(
      "mapN.xy *= normalScale;",
      `mapN.xy *= normalScale;\n\tmapN.xy += ( texture2D( knitMap, vMapUv * knitRepeat ).xy * 2.0 - 1.0 ) * ${KNIT_SCALE.toFixed(2)};`,
    );
}

/** My shirt's printed front: the kit fabric with the chest's relief and gloss. */
function frontFabric(source: Texture, drape: number) {
  const mat = kitFabric(source, drape);
  const { normalMap, roughnessMap } = getFrontSurface();
  mat.normalMap = normalMap;
  mat.normalScale.set(1, 1);
  mat.roughnessMap = roughnessMap;
  mat.roughness = 1;
  mat.onBeforeCompile = (shader) => frontOnCompile(shader, drape);
  return mat;
}

const plain = new Map<number, MeshStandardMaterial>();
/** The unprinted front of the shirts that hang back-out: no map, one material per drape. */
function plainFabric(drape: number) {
  let mat = plain.get(drape);
  if (!mat) {
    mat = clothMaterial({ color: new Color(FABRIC).multiply(CLOTH) });
    mat.onBeforeCompile = (shader) => fabricOnCompile(shader, drape);
    plain.set(drape, mat);
  }
  return mat;
}

let rib: MeshStandardMaterial | null = null;
/**
 * The collar and cuffs: navy 1x1 rib knit, ribs about 2.5 mm apart running
 * across the band (the band's UVs run along it, 2 cm per unit), tipped with a
 * fine gold stripe along the rolled edge (v about 0.53 across the band: see
 * band() in drape.py, whose profile rolls over the edge from v 0.44 to 0.67).
 */
function ribbed() {
  if (rib) return rib;
  const W = 64;
  const H = 32;
  const ribs = 8;
  const colour = document.createElement("canvas");
  const normal = document.createElement("canvas");
  colour.width = normal.width = W;
  colour.height = normal.height = H;
  const cc = colour.getContext("2d")!;
  const nc = normal.getContext("2d")!;
  const ci = cc.createImageData(W, H);
  const ni = nc.createImageData(W, H);
  // (mixed as sRGB bytes, as they're written)
  const hex = (h: string) => [1, 3, 5].map((k) => parseInt(h.slice(k, k + 2), 16) / 255);
  const navy = hex(C.navy);
  const gold = hex(KIT_GOLD);
  for (let y = 0; y < H; y++) {
    // canvas rows run down from v = 1 (the texture is flipped): the tipping is a 2.5 mm stripe on the roll
    const v = 1 - (y + 0.5) / H;
    const tip = Math.min(1, 1.6 * Math.max(0, 1 - Math.abs(v - 0.53) / 0.07));
    const base = { r: navy[0] + (gold[0] - navy[0]) * tip, g: navy[1] + (gold[1] - navy[1]) * tip, b: navy[2] + (gold[2] - navy[2]) * tip };
    for (let x = 0; x < W; x++) {
      const a = ((x + 0.5) / W) * ribs * Math.PI * 2;
      const h = Math.cos(a); // ridge at the rib's middle, a groove between
      const slope = -Math.sin(a) * 0.9;
      const len = Math.hypot(slope, 1);
      const shade = 0.86 + 0.14 * (0.5 + 0.5 * h);
      const i = (y * W + x) * 4;
      ci.data[i] = Math.round(255 * base.r * shade);
      ci.data[i + 1] = Math.round(255 * base.g * shade);
      ci.data[i + 2] = Math.round(255 * base.b * shade);
      ci.data[i + 3] = 255;
      ni.data[i] = ((-slope / len) * 0.5 + 0.5) * 255;
      ni.data[i + 1] = 128;
      ni.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      ni.data[i + 3] = 255;
    }
  }
  cc.putImageData(ci, 0, 0);
  nc.putImageData(ni, 0, 0);
  const map = new CanvasTexture(colour);
  map.colorSpace = SRGBColorSpace;
  const normalMap = new CanvasTexture(normal);
  normalMap.colorSpace = NoColorSpace;
  for (const t of [map, normalMap]) {
    t.wrapS = RepeatWrapping;
    t.anisotropy = 8;
  }
  rib = new MeshStandardMaterial({ map, normalMap, normalScale: new Vector2(0.7, 0.7), roughness: 0.78 });
  return rib;
}

/**
 * The shirt itself is cloth-simulated in Blender (blender/agent-jerseys/drape.py):
 * cut from the same pattern as the canvas above, it fell onto the hanger, so
 * the print follows real folds, the sleeves hang and the chest falls in under
 * the collar. One shared geometry; `drape` blends its two settled drapes.
 */
function ShirtModel({ back, front, drape }: { back: Texture; front?: Texture; drape: number }) {
  const object = useModel("shirt.glb", (mesh, mat) => {
    if (mesh.morphTargetInfluences) mesh.morphTargetInfluences[0] = drape;
    if (mat.name === "ShirtBack") return kitFabric(back, drape);
    if (mat.name === "ShirtFront") return front ? frontFabric(front, drape) : plainFabric(drape);
    if (mat.name === "Trim") return ribbed();
  });
  return <primitive object={object} />;
}
preloadModel("shirt.glb");

/**
 * Where the locker's slatted back panel is, behind the shirt's hanging point
 * (metres along the shirt's -z): the hanger hangs 12 cm in front of the slats,
 * and the shadow lies just in front of them (and of the lockers' light wash).
 */
const PANEL_GAP = 0.108;
/**
 * How steeply the shadow falls: metres down the panel per metre the cloth
 * stands off it. The lockers' spot is 1.9 m up and 3.6 m out (0.55), and the
 * strip under each shelf lights the shirt from just above, so it falls steeper.
 */
const SHADOW_DROP = 0.9;
/** The shadow's texture resolution: about 4 mm a pixel, plenty for a shadow this soft. */
const SHADOW_PX = 240;

/**
 * The shirt's soft shadow on the locker's back panel: the cloth (and its
 * hanger) as the lockers' spot sees it, cast back and down onto the slats.
 * The back panel draws with baked light, so it can't take a live shadow; this
 * is the shadow's shape drawn once from the model itself (its drape blend and
 * turn included), as a tight contact shadow inside a wide, faint falloff.
 * Without it the shirt sat flat on the wood like a sticker.
 */
function shadowTexture(roots: Object3D[], drape: number, turn: number, lean: number, drop: number) {
  const pts: number[] = [];
  const tris: number[] = [];
  const v = new Vector3();
  const dv = new Vector3();
  const c = Math.cos(turn);
  const s = Math.sin(turn);
  for (const root of roots) {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      const mesh = o as Mesh;
      if (!mesh.isMesh) return;
      const g = mesh.geometry;
      const pos = g.attributes.position;
      const morph = g.morphAttributes.position?.[0];
      const base = pts.length / 2;
      for (let i = 0; i < pos.count; i++) {
        v.fromBufferAttribute(pos, i);
        if (morph && drape) v.addScaledVector(dv.fromBufferAttribute(morph, i), drape);
        v.applyMatrix4(mesh.matrixWorld);
        // turned on its hook, then cast along the light onto the panel
        const x = v.x * c + v.z * s;
        const z = -v.x * s + v.z * c;
        const depth = z + PANEL_GAP;
        pts.push(x + depth * lean, v.y - depth * drop);
      }
      const index = g.index;
      const n = index ? index.count : pos.count;
      for (let i = 0; i < n; i++) tris.push(base + (index ? index.getX(i) : i));
    });
  }
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < pts.length; i += 2) {
    x0 = Math.min(x0, pts[i]);
    x1 = Math.max(x1, pts[i]);
    y0 = Math.min(y0, pts[i + 1]);
    y1 = Math.max(y1, pts[i + 1]);
  }
  // room round the silhouette for the falloff
  const pad = 0.09;
  x0 -= pad;
  x1 += pad;
  y0 -= pad;
  y1 += pad;
  const W = Math.round((x1 - x0) * SHADOW_PX);
  const H = Math.round((y1 - y0) * SHADOW_PX);
  // The silhouette, filled triangle by triangle into a mask. (A canvas path of
  // twelve thousand little triangles took a fifth of a second to fill; this
  // takes a few milliseconds.)
  const silhouette = document.createElement("canvas");
  silhouette.width = W;
  silhouette.height = H;
  const sctx = silhouette.getContext("2d")!;
  const mask = sctx.createImageData(W, H);
  const px = (k: number) => (pts[k * 2] - x0) * SHADOW_PX;
  const py = (k: number) => (y1 - pts[k * 2 + 1]) * SHADOW_PX;
  for (let i = 0; i < tris.length; i += 3) {
    const ax = px(tris[i]), ay = py(tris[i]);
    const bx = px(tris[i + 1]), by = py(tris[i + 1]);
    const cx = px(tris[i + 2]), cy = py(tris[i + 2]);
    const area = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
    if (!area) continue;
    const left = Math.max(0, Math.floor(Math.min(ax, bx, cx)));
    const right = Math.min(W - 1, Math.ceil(Math.max(ax, bx, cx)));
    const top = Math.max(0, Math.floor(Math.min(ay, by, cy)));
    const bottom = Math.min(H - 1, Math.ceil(Math.max(ay, by, cy)));
    for (let y = top; y <= bottom; y++)
      for (let x = left; x <= right; x++) {
        // pixel centres inside the triangle (either winding)
        const u = ((bx - x - 0.5) * (cy - y - 0.5) - (by - y - 0.5) * (cx - x - 0.5)) / area;
        const w = ((cx - x - 0.5) * (ay - y - 0.5) - (cy - y - 0.5) * (ax - x - 0.5)) / area;
        if (u >= 0 && w >= 0 && u + w <= 1) mask.data[(y * W + x) * 4 + 3] = 255;
      }
  }
  sctx.putImageData(mask, 0, 0);
  // drawn far off the canvas, so only its blurred shadow lands here: the wide,
  // faint falloff (the room's light, mostly blocked), then the contact shadow
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const OFF = W + 200;
  ctx.shadowOffsetX = OFF;
  for (const [blur, alpha] of [
    [0.06, 0.5],
    [0.02, 0.8],
  ]) {
    ctx.shadowBlur = blur * SHADOW_PX;
    ctx.shadowColor = `rgba(0,0,0,${alpha})`;
    ctx.drawImage(silhouette, -OFF, 0);
  }
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  return { map, size: [x1 - x0, y1 - y0] as [number, number], centre: [(x0 + x1) / 2, (y0 + y1) / 2] as [number, number] };
}

function ShadowDecal({ number, turn, lean, opacity, away }: { number: number; turn: number; lean: number; opacity: number; away?: string }) {
  const shirt = useGLB(assetUrl("/models/shirt.glb")).scene;
  const hanger = useGLB(assetUrl("/models/hanger.glb")).scene;
  // the lockers' spot is about 3.6 m out and 1.9 m up from the shirts
  const { map, size, centre } = useMemo(() => shadowTexture([shirt, hanger], drapeOf(number), turn, lean, SHADOW_DROP), [shirt, hanger, number, turn, lean]);
  const material = useRef<MeshBasicMaterial>(null);
  // my shirt's shadow goes with it when it lifts out on About
  const out = useEased(useIsAt(away ?? "\0"), 2.6);
  useFrame(() => {
    if (away && material.current) material.current.opacity = opacity * Math.max(0, 1 - out.current * 2.5);
  });
  return (
    <mesh position={[centre[0], centre[1], -PANEL_GAP]} renderOrder={1} raycast={() => null}>
      <planeGeometry args={size} />
      <meshBasicMaterial ref={material} map={map} color="#000" transparent opacity={opacity} depthWrite={false} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

/**
 * A hanging shirt's shadow on the locker's back, placed at the shirt's hanging
 * point (the hanger's origin). `turn` is how far the hanger has swivelled on
 * its hook, `x` the locker's position across the room (the spot is in the
 * middle, so the outer shirts' shadows fall a little outwards); with `away`,
 * the shadow fades while that page is open (my shirt lifts out on About).
 */
export function ShirtShadow({ number, turn = 0, x = 0, opacity = 0.7, away }: { number: number; turn?: number; x?: number; opacity?: number; away?: string }) {
  return (
    <Optional>
      <ShadowDecal number={number} turn={turn} lean={x / 3.6} opacity={opacity} away={away} />
    </Optional>
  );
}
