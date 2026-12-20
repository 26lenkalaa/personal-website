"use client";

import { site } from "@/content/site";
import { C, display, text, useCanvasTexture } from "./helpers";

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

function drawShirt(
  ctx: CanvasRenderingContext2D,
  w: number,
  side: "back" | "front",
  number: number,
  name?: string,
) {
  ctx.fillStyle = C.lily;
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

  ctx.fillStyle = C.navy;
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  if (side === "back") {
    if (name) {
      ctx.font = text(50, 700);
      ctx.fillText(name.toUpperCase(), w / 2, 150);
    }
    ctx.font = display(260, 800);
    ctx.fillText(String(number), w / 2, name ? 365 : 330);
  } else {
    // small crest on the chest and the number
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.arc(352, 200, 34, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = display(30, 800);
    ctx.fillText(site.initials, 352, 202);
    ctx.font = display(64, 800);
    ctx.fillText(String(number), 170, 205);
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
  const back = useCanvasTexture(512, 600, (ctx, w) => drawShirt(ctx, w, "back", number, name));
  const front = useCanvasTexture(512, 600, (ctx, w) => drawShirt(ctx, w, "front", number));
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
