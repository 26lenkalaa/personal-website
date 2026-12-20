"use client";

import { C, display, useCanvasTexture } from "./helpers";

/**
 * Wayfinding signage in the room's own style: a navy plate with a thin brass
 * edge and white lettering. Used to label what each object opens, so the
 * labels live in the room rather than floating over it.
 */
export function Sign({
  text,
  width,
  height = 0.16,
  position,
  rotation = [0, 0, 0],
  glow = 0.35,
}: {
  text: string;
  width: number;
  height?: number;
  position: [number, number, number];
  rotation?: [number, number, number];
  /** How much the lettering glows, so it stays readable from across the room. */
  glow?: number;
}) {
  const ratio = width / height;
  const H = 128;
  const W = Math.round(H * ratio);
  const tex = useCanvasTexture(
    W,
    H,
    (ctx, w, h) => {
    ctx.fillStyle = C.navy;
    ctx.beginPath();
    ctx.roundRect(0, 0, w, h, h * 0.18);
    ctx.fill();
    ctx.strokeStyle = C.gold;
    ctx.lineWidth = h * 0.05;
    ctx.beginPath();
    ctx.roundRect(h * 0.08, h * 0.08, w - h * 0.16, h - h * 0.16, h * 0.12);
    ctx.stroke();
    ctx.fillStyle = C.lily;
    ctx.font = display(h * 0.46, 700);
    ctx.letterSpacing = `${Math.round(h * 0.14)}px`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(text, w / 2 + h * 0.07, h / 2 + h * 0.03);
    },
    undefined,
    3,
  );
  return (
    <mesh position={position} rotation={rotation}>
      <boxGeometry args={[width, height, 0.015]} />
      <meshStandardMaterial attach="material-0" color={C.navyDeep} />
      <meshStandardMaterial attach="material-1" color={C.navyDeep} />
      <meshStandardMaterial attach="material-2" color={C.navyDeep} />
      <meshStandardMaterial attach="material-3" color={C.navyDeep} />
      <meshStandardMaterial
        attach="material-4"
        map={tex}
        emissiveMap={tex}
        emissive="#ffffff"
        emissiveIntensity={glow}
        roughness={0.45}
        metalness={0.1}
      />
      <meshStandardMaterial attach="material-5" color={C.navyDeep} />
    </mesh>
  );
}
