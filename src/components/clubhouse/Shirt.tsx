"use client";

import { CanvasTexture, Color, MeshPhysicalMaterial, NoColorSpace, Vector2, type Texture } from "three";
import { drawCrestBadge } from "@/lib/crest";
import { C, face, useCanvasTexture } from "./helpers";
import { crispMaps, preloadModel, useModel } from "./useModel";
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

/** A few long, shallow creases where the shirt hangs off the hanger. */
const CREASES: [number, number, number, number, number, number][] = [
  [150, 220, 162, 380, 146, 560],
  [362, 230, 350, 400, 368, 556],
  [212, 90, 196, 150, 178, 210],
  [300, 90, 318, 150, 334, 206],
  [236, 470, 252, 520, 240, 572],
];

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

  // soft folds and side shading
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, "rgba(19,34,87,0.14)");
  g.addColorStop(0.22, "rgba(19,34,87,0.02)");
  g.addColorStop(0.5, "rgba(255,255,255,0.05)");
  g.addColorStop(0.78, "rgba(19,34,87,0.02)");
  g.addColorStop(1, "rgba(19,34,87,0.14)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, 600);
  const v = ctx.createLinearGradient(0, 0, 0, 600);
  v.addColorStop(0, "rgba(19,34,87,0.06)");
  v.addColorStop(0.25, "rgba(19,34,87,0)");
  v.addColorStop(1, "rgba(19,34,87,0.08)");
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
  // soft creases from hanging: long shallow shadows with a lit edge beside them
  for (const [x1, y1, cx, cy, x2, y2] of CREASES) {
    ctx.lineCap = "round";
    ctx.strokeStyle = "rgba(40,36,28,0.07)";
    ctx.lineWidth = 9;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.stroke();
    ctx.strokeStyle = "rgba(255,255,255,0.10)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(x1 + 6, y1);
    ctx.quadraticCurveTo(cx + 6, cy, x2 + 6, y2);
    ctx.stroke();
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

  if (side === "back") {
    if (name) drawKitName(ctx, name, w / 2, NAME_Y, 290, { capHeight: NUMBER_H * 0.29 });
    // Sized like a real kit: about a third of the back's height and at most ~70%
    // of the torso's width, so two-digit numbers keep clear of the side panels.
    drawKitNumber(ctx, String(number), w / 2, name ? NUMBER_Y : 340, NUMBER_H, 200);
  } else {
    // the club crest over the heart (the wearer's left), and the sponsor across the chest
    // The gold is drawn dark on purpose. The About spotlight lifts this shirt
    // so far that any bright colour lands on the tone curve's shoulder and
    // comes out the same cream as the cloth: the pale gold the crest had melted
    // into the shirt, so its rim and reeds lost their edges and it read as a blob.
    // An antique gold here renders as a rich mid gold beside the off-white.
    drawCrestBadge(ctx, 334, 178, 86, {
      font: cormorantFamily(),
      embroidered: true,
      colours: { shield: "#0a1546", field: "#142572", edge: "#8a7330", reed: "#957d36", letters: "#b89c4c", light: "#a88f42", deep: "#5a4a1c" },
    });
    ctx.save();
    ctx.fillStyle = C.navy;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    // A bold, wide print like a real shirt sponsor, sized to fit the chest
    // (clear of the navy side panels) instead of squeezed by fillText's maxWidth,
    // which thinned the strokes until they blurred at a distance.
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
}

/**
 * A white home shirt, back facing +z. Most shirts hang with their backs out,
 * so only shirts that turn around (mine) get a front; the rest stay light.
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
      {front ? <FrontedShirt back={back} number={number} /> : <ShirtModel back={back} />}
    </Optional>
  );
}

/** My shirt: the back as usual, plus a printed front (crest and sponsor) for when it turns round. */
function FrontedShirt({ back, number }: { back: Texture; number: number }) {
  // Drawn finer than the backs (2048 px tall; phones get their smaller cap): the
  // crest and sponsor are seen close up on About, where the shirt turns to face you.
  const front = useCanvasTexture(512, 600, (ctx, w) => drawShirt(ctx, w, "front", number), undefined, 2048 / 600);
  return <ShirtModel back={back} front={front} />;
}

/**
 * The shirt itself is modelled in Blender: it hangs with real folds, a collar
 * and cuffs. Its back is mapped exactly to the canvas above, so each player's
 * name, number and trim are painted on as before.
 */
/**
 * Printed fabric: matte, with a soft sheen that brightens the knit at grazing
 * angles (the folds and the shirt's edges), as polyester kit fabric does.
 */
let drape: CanvasTexture | null = null;
/**
 * The drape of a shirt hanging from its shoulders, as a normal map: soft
 * vertical folds that open out towards the hem, a sag under the hanger and a
 * couple of diagonal creases, so the printed back isn't a flat card. A height
 * field turned into normals, drawn once and shared by every shirt.
 */
function getDrape() {
  if (drape) return drape;
  const W = 256, H = 300;
  const height = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    const v = y / H; // 0 at the collar, 1 at the hem
    for (let x = 0; x < W; x++) {
      const u = x / W;
      // folds widen and deepen towards the hem
      const folds =
        Math.sin(u * Math.PI * (5 - 1.5 * v) + v * 1.3) * (0.25 + 0.75 * v) * 0.9 +
        Math.sin(u * Math.PI * 11 + 2.1 + v * 3) * 0.22 * v;
      // the sag between the hanger's shoulders
      const sag = Math.exp(-((v - 0.16) ** 2) / 0.004) * Math.sin(u * Math.PI) * 0.6;
      // two loose diagonal creases from the armpits
      const crease =
        Math.exp(-((u - 0.22 - v * 0.25) ** 2) / 0.0012) * 0.5 * Math.max(0, 0.75 - v) +
        Math.exp(-((u - 0.78 + v * 0.22) ** 2) / 0.0012) * 0.45 * Math.max(0, 0.7 - v);
      height[y * W + x] = folds + sag - crease;
    }
  }
  const c = document.createElement("canvas");
  c.width = W;
  c.height = H;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(W, H);
  const k = 6;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const at = (xx: number, yy: number) => height[Math.min(H - 1, Math.max(0, yy)) * W + Math.min(W - 1, Math.max(0, xx))];
      const dx = (at(x + 1, y) - at(x - 1, y)) * k;
      const dy = (at(x, y + 1) - at(x, y - 1)) * k;
      const len = Math.hypot(dx, dy, 1);
      const i = (y * W + x) * 4;
      img.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  drape = new CanvasTexture(c);
  drape.colorSpace = NoColorSpace;
  drape.flipY = false;
  return drape;
}

function kitFabric(source: Texture) {
  const map = source.clone();
  map.flipY = false; // glTF UVs
  map.needsUpdate = true;
  const mat = new MeshPhysicalMaterial({ map, roughness: 0.78, sheen: 0.55, sheenRoughness: 0.5, sheenColor: "#ffffff", normalMap: getDrape(), normalScale: new Vector2(0.55, 0.55) });
  mat.color.copy(CLOTH);
  return crispMaps(mat);
}

function ShirtModel({ back, front }: { back: Texture; front?: Texture }) {
  const object = useModel("shirt.glb", (mesh, mat) => {
    if (front && mesh.name === "ShirtFront") return kitFabric(front);
    if (mesh.name !== "ShirtBack") {
      // the front and inside match the painted back's off-white
      if (mat.name === "ShirtFabric") mat.color.set(FABRIC).multiply(CLOTH);
      return;
    }
    return kitFabric(back);
  }, { merge: true });
  return <primitive object={object} />;
}
preloadModel("shirt.glb");
