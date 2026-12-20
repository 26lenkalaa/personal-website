"use client";

import { site } from "@/content/site";
import { Suspense } from "react";
import { MeshStandardMaterial, type Texture } from "three";
import { C, display, useCanvasTexture } from "./helpers";
import { crispMaps, preloadModel, useModel } from "./useModel";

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

/** Our own club crest: a navy shield with a gold edge and the initials. */
function drawCrest(ctx: CanvasRenderingContext2D, cx: number, cy: number, size: number) {
  const w = size;
  const h = size * 1.18;
  ctx.save();
  ctx.translate(cx, cy - h / 2);
  const shield = () => {
    ctx.beginPath();
    ctx.moveTo(-w / 2, 0);
    ctx.lineTo(w / 2, 0);
    ctx.lineTo(w / 2, h * 0.5);
    ctx.quadraticCurveTo(w / 2, h * 0.86, 0, h);
    ctx.quadraticCurveTo(-w / 2, h * 0.86, -w / 2, h * 0.5);
    ctx.closePath();
  };
  shield();
  ctx.fillStyle = C.navy;
  ctx.fill();
  ctx.lineWidth = size * 0.07;
  ctx.strokeStyle = C.gold;
  ctx.stroke();
  // a thin band across the top, then the initials
  ctx.fillStyle = C.gold;
  ctx.fillRect(-w / 2 + size * 0.12, h * 0.14, w - size * 0.24, size * 0.05);
  ctx.fillStyle = C.lily;
  ctx.font = display(size * 0.42, 800);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(site.initials, 0, h * 0.52);
  ctx.restore();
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
) {
  ctx.save();
  ctx.fontStretch = "condensed";
  ctx.font = display(height * 1.38, 800);
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.letterSpacing = `${Math.round(height * 0.02)}px`;
  const m = ctx.measureText(value);
  const glyphH = m.actualBoundingBoxAscent + m.actualBoundingBoxDescent;
  // Fit to the box: same height for every number, squeezed if it's too wide.
  const sy = height / glyphH;
  const sx = Math.min(sy, maxWidth / m.width);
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
  }: { capHeight?: number; tracking?: number; stretch?: CanvasFontStretch; pinline?: boolean } = {},
) {
  ctx.save();
  const label = name.toUpperCase();
  // Setting the font resets the stretch, so it's always set second.
  const setFont = (size: number) => {
    ctx.font = display(size, 800);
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
}

// The back's number is this tall; the name's capitals are 0.29 of it, as on
// real kits. The name sits just under the collar (its shadow ends at y = 66),
// a quarter of the way down to the number's top (y = 266), leaving a clear
// gap above the number.
const NUMBER_H = 192;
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
  ctx.fillStyle = "#e9edf3";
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
    // crest over the heart (the wearer's left), and HUSKIES across the chest
    drawCrest(ctx, 340, 178, 54);
    ctx.save();
    ctx.fillStyle = C.navy;
    ctx.fontStretch = "condensed";
    ctx.font = display(62, 800);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.letterSpacing = "6px";
    ctx.fillText("HUSKIES", w / 2 + 3, 305);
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
}: {
  number: number;
  name?: string;
  /** Texture scale; named shirts default to 2x so the lettering stays crisp. */
  sharpness?: number;
}) {
  const back = useCanvasTexture(512, 600, (ctx, w) => drawShirt(ctx, w, "back", number, name), undefined, sharpness ?? (name ? 2 : 1));
  return (
    <Suspense fallback={null}>
      <ShirtModel back={back} />
    </Suspense>
  );
}

/**
 * The shirt itself is modelled in Blender: it hangs with real folds, a collar
 * and cuffs. Its back is mapped exactly to the canvas above, so each player's
 * name, number and trim are painted on as before.
 */
function ShirtModel({ back }: { back: Texture }) {
  const object = useModel("shirt.glb", (mesh) => {
    if (mesh.name !== "ShirtBack") return;
    const map = back.clone();
    map.flipY = false; // glTF UVs
    map.needsUpdate = true;
    return crispMaps(new MeshStandardMaterial({ map, roughness: 0.8 }));
  }, { merge: true });
  return <primitive object={object} />;
}
preloadModel("shirt.glb");
