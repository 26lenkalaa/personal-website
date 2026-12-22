"use client";

import { CanvasTexture, Color, DoubleSide, MeshStandardMaterial, NoColorSpace, RepeatWrapping, SRGBColorSpace, Vector2, type Texture } from "three";
import { drawCrestBadge } from "@/lib/crest";
import { isSoftwareRenderer } from "@/lib/renderTier";
import { C, face, useCanvasTexture } from "./helpers";
import { crispOnCompile, preloadModel, useModel } from "./useModel";
import { Optional } from "./Optional";

const cormorantFamily = () => getComputedStyle(document.documentElement).getPropertyValue("--font-cormorant").trim() || "serif";
const barlowFamily = () => getComputedStyle(document.documentElement).getPropertyValue("--font-barlow").trim() || "sans-serif";

/** Shirt silhouette: soft shoulders, set-in sleeves and a slightly curved hem. */
function outline(ctx: CanvasRenderingContext2D, side: "back" | "front") {
  const neckDip = side === "front" ? 96 : 62;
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
 * little cool. At full strength the room's warm key light drove the white
 * fabric past the top of the tone curve (its red channel sat at 255), which
 * flattened the folds, turned the white kit peach and washed the gold crest
 * into the cloth. This keeps the kit reading as white, with its shading.
 */
const CLOTH = new Color(0.88, 0.9, 0.94);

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
  // fine tonal pinstripes, like the knit of a modern kit
  ctx.fillStyle = "rgba(19,34,87,0.025)";
  for (let x = 0; x < w; x += 10) ctx.fillRect(x, 0, 4, 600);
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

  // sleeve cuffs: navy band with a thin white line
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
    ctx.strokeStyle = "rgba(245,247,251,0.9)";
    ctx.lineWidth = 3;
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

  // collar: a navy band, a V at the front, with a shadow just inside
  const dip = side === "front" ? 96 : 62;
  ctx.lineCap = "round";
  ctx.strokeStyle = "rgba(10,18,50,0.25)";
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.moveTo(190, 46);
  ctx.quadraticCurveTo(256, dip + 14, 322, 46);
  ctx.stroke();
  ctx.strokeStyle = C.navy;
  ctx.lineWidth = 16;
  ctx.beginPath();
  if (side === "front") {
    ctx.moveTo(184, 36);
    ctx.lineTo(256, dip);
    ctx.lineTo(328, 36);
  } else {
    ctx.moveTo(184, 36);
    ctx.quadraticCurveTo(256, dip, 328, 36);
  }
  ctx.stroke();
  // the collar's cover stitch, just below the ribbed band
  stitch(ctx, () => {
    if (side === "front") {
      ctx.moveTo(177, 45);
      ctx.lineTo(256, dip + 11);
      ctx.lineTo(335, 45);
    } else {
      ctx.moveTo(178, 47);
      ctx.quadraticCurveTo(256, dip + 14, 334, 47);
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
const CREST: [number, number, number] = [334, 178, 86];
function drawFrontCrest(ctx: CanvasRenderingContext2D, colours: typeof CREST_THREAD, embroidered = true, grow = 1) {
  const [x, y, size] = CREST;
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
  let size = 52;
  const fit = () => {
    ctx.font = `800 ${size}px ${barlowFamily()}`;
    ctx.letterSpacing = `${size * spacing}px`;
    return ctx.measureText(label).width - size * spacing;
  };
  while (fit() > 236 && size > 30) size -= 1;
  ctx.fillText(label, w / 2 + 2 + (size * spacing) / 2, 312);
  ctx.restore();
}

/**
 * How each shirt hangs: a blend between the two drapes settled in Blender
 * (see blender/agent-jerseys/drape.py), so the row isn't five copies of one
 * fold. Mine (19) hangs in the first, which reads best from the front when it
 * turns round on About.
 */
const DRAPE: Record<number, number> = { 10: 0.65, 7: 0.3, 19: 0, 11: 0.85, 26: 0.45 };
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
const PRINT_ROUGHNESS = 0.48;

/** The inside of the shirt, seen through the collar and the sleeves: the bare cloth, a shade darker. */
const INSIDE = new Color(FABRIC).multiply(CLOTH).multiplyScalar(0.86);
const insideGlsl = `vec3(${INSIDE.r.toFixed(3)}, ${INSIDE.g.toFixed(3)}, ${INSIDE.b.toFixed(3)})`;

/**
 * The cloth is one surface drawn from both sides, printed outside and plain
 * inside, rather than a second, inner copy of the whole shirt. On top of the
 * crisp lettering patch: the inner side shows the bare cloth's colour instead
 * of the print, and the print is a touch glossier than the knit.
 */
function fabricOnCompile(shader: { fragmentShader: string }) {
  crispOnCompile(shader);
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <color_fragment>", `#include <color_fragment>\n\tif ( ! gl_FrontFacing ) diffuseColor.rgb = ${insideGlsl};`)
    // the print (marked by its lower alpha in the map) is smoother than the cloth
    .replace(
      "#include <roughnessmap_fragment>",
      `#include <roughnessmap_fragment>\n\troughnessFactor = mix( ${PRINT_ROUGHNESS.toFixed(2)}, roughnessFactor, smoothstep( ${PRINT_ALPHA.toFixed(2)}, 1.0, diffuseColor.a ) );`,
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

const KNIT_SCALE = 0.35;

/** Printed kit fabric: matte polyester, its knit catching the light up close. */
function kitFabric(source: Texture) {
  const map = source.clone();
  map.flipY = false; // glTF UVs
  map.needsUpdate = true;
  const mat = new MeshStandardMaterial({ map, roughness: 0.74, side: DoubleSide, normalMap: getKnit(), normalScale: new Vector2(KNIT_SCALE, KNIT_SCALE) });
  mat.color.copy(CLOTH);
  mat.onBeforeCompile = fabricOnCompile;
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
function frontOnCompile(shader: { fragmentShader: string; uniforms: Record<string, { value: unknown }> }) {
  fabricOnCompile(shader);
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
function frontFabric(source: Texture) {
  const mat = kitFabric(source);
  const { normalMap, roughnessMap } = getFrontSurface();
  mat.normalMap = normalMap;
  mat.normalScale.set(1, 1);
  mat.roughnessMap = roughnessMap;
  mat.roughness = 1;
  mat.onBeforeCompile = frontOnCompile;
  return mat;
}

let plain: MeshStandardMaterial | null = null;
/** The unprinted front of the shirts that hang back-out: one material for all of them. */
function plainFabric() {
  if (!plain) {
    plain = new MeshStandardMaterial({ color: new Color(FABRIC).multiply(CLOTH), roughness: 0.74, side: DoubleSide, normalMap: getKnit(), normalScale: new Vector2(KNIT_SCALE, KNIT_SCALE) });
    plain.onBeforeCompile = fabricOnCompile;
  }
  return plain;
}

let rib: MeshStandardMaterial | null = null;
/**
 * The collar and cuffs: navy 1x1 rib knit, ribs about 2.5 mm apart running
 * across the band (the band's UVs run along it, 2 cm per unit).
 */
function ribbed() {
  if (rib) return rib;
  const W = 64;
  const ribs = 8;
  const colour = document.createElement("canvas");
  const normal = document.createElement("canvas");
  colour.width = normal.width = W;
  colour.height = normal.height = 4;
  const cc = colour.getContext("2d")!;
  const nc = normal.getContext("2d")!;
  const ci = cc.createImageData(W, 4);
  const ni = nc.createImageData(W, 4);
  for (let x = 0; x < W; x++) {
    const a = ((x + 0.5) / W) * ribs * Math.PI * 2;
    const h = Math.cos(a); // ridge at the rib's middle, a groove between
    const slope = -Math.sin(a) * 0.9;
    const len = Math.hypot(slope, 1);
    const shade = Math.round(255 * (0.86 + 0.14 * (0.5 + 0.5 * h)));
    for (let y = 0; y < 4; y++) {
      const i = (y * W + x) * 4;
      ci.data[i] = ci.data[i + 1] = ci.data[i + 2] = shade;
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
    t.wrapS = t.wrapT = RepeatWrapping;
    t.anisotropy = 8;
  }
  rib = new MeshStandardMaterial({ color: C.navy, map, normalMap, normalScale: new Vector2(0.7, 0.7), roughness: 0.78 });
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
    if (mat.name === "ShirtBack") return kitFabric(back);
    if (mat.name === "ShirtFront") return front ? frontFabric(front) : plainFabric();
    if (mat.name === "Trim") return ribbed();
  });
  return <primitive object={object} />;
}
preloadModel("shirt.glb");
