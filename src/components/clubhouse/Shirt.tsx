"use client";

import { site } from "@/content/site";
import { C, display, useCanvasTexture } from "./helpers";

function outline(ctx: CanvasRenderingContext2D) {
  ctx.beginPath();
  ctx.moveTo(150, 30);
  ctx.quadraticCurveTo(256, 70, 362, 30);
  ctx.lineTo(500, 110);
  ctx.lineTo(452, 232);
  ctx.lineTo(396, 208);
  ctx.lineTo(402, 590);
  ctx.lineTo(110, 590);
  ctx.lineTo(116, 208);
  ctx.lineTo(60, 232);
  ctx.lineTo(12, 110);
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

/** The name across the shoulders: condensed capitals, evenly spaced. */
export function drawKitName(ctx: CanvasRenderingContext2D, name: string, cx: number, cy: number, maxWidth: number) {
  ctx.save();
  ctx.fontStretch = "condensed";
  ctx.font = display(46, 800);
  ctx.letterSpacing = "6px";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  const label = name.toUpperCase();
  const width = ctx.measureText(label).width;
  ctx.translate(cx, cy);
  if (width > maxWidth) ctx.scale(maxWidth / width, 1);
  ctx.fillStyle = C.navy;
  ctx.fillText(label, 0, 0);
  ctx.restore();
}

function drawShirt(
  ctx: CanvasRenderingContext2D,
  w: number,
  side: "back" | "front",
  number: number,
  name?: string,
) {
  // a touch off-white, so the fabric doesn't blow out under the lights
  ctx.fillStyle = "#e6eaf1";
  outline(ctx);
  ctx.fill();
  // subtle side shading
  const g = ctx.createLinearGradient(0, 0, w, 0);
  g.addColorStop(0, "rgba(19,34,87,0.10)");
  g.addColorStop(0.5, "rgba(19,34,87,0)");
  g.addColorStop(1, "rgba(19,34,87,0.10)");
  ctx.fillStyle = g;
  outline(ctx);
  ctx.fill();
  // navy collar and cuffs
  ctx.strokeStyle = C.navy;
  ctx.lineWidth = 14;
  ctx.beginPath();
  ctx.moveTo(500, 110);
  ctx.lineTo(452, 232);
  ctx.moveTo(12, 110);
  ctx.lineTo(60, 232);
  ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(160, 34);
  ctx.quadraticCurveTo(256, side === "front" ? 110 : 74, 352, 34);
  ctx.stroke();

  if (side === "back") {
    if (name) drawKitName(ctx, name, w / 2, 150, 300);
    drawKitNumber(ctx, String(number), w / 2, name ? 372 : 345, 230, 250);
  } else {
    // small crest on the chest and a small number opposite
    ctx.strokeStyle = C.navy;
    ctx.fillStyle = C.navy;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(352, 200, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = display(30, 800);
    ctx.fillText(site.initials, 352, 202);
    drawKitNumber(ctx, String(number), 165, 205, 60, 70);
  }
}

/** A white home shirt seen from both sides (back faces +z). */
export function Shirt({
  number,
  name,
  width = 0.66,
}: {
  number: number;
  name?: string;
  width?: number;
}) {
  const back = useCanvasTexture(512, 600, (ctx, w) => drawShirt(ctx, w, "back", number, name), undefined, name ? 2 : 1.5);
  const front = useCanvasTexture(512, 600, (ctx, w) => drawShirt(ctx, w, "front", number), undefined, 1.5);
  const h = width * (600 / 512);
  return (
    <group>
      <mesh position={[0, 0, 0.002]} castShadow>
        <planeGeometry args={[width, h]} />
        <meshStandardMaterial map={back} transparent alphaTest={0.5} roughness={0.8} />
      </mesh>
      <mesh rotation-y={Math.PI} position={[0, 0, -0.002]}>
        <planeGeometry args={[width, h]} />
        <meshStandardMaterial map={front} transparent alphaTest={0.5} roughness={0.8} />
      </mesh>
    </group>
  );
}
