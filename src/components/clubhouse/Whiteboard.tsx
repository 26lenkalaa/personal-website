"use client";

import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { site } from "@/content/site";
import { C, display, smooth, text, useCanvasTexture, useEased, useIsAt } from "./helpers";
import { Hotspot } from "./Hotspot";

const BW = 2.0;
const BH = 1.25;
const CENTER_Y = 1.45;
export const BOARD_POS: [number, number, number] = [5.4, 0, -2.0];
export const BOARD_ROT = -(Math.PI / 2 - 0.35);

// 4-3-3, attacking to the right. [x, y] as fractions of the pitch.
const FORMATION: [number, number][] = [
  [0.07, 0.5],
  [0.25, 0.15], [0.22, 0.38], [0.22, 0.62], [0.25, 0.85],
  [0.48, 0.28], [0.44, 0.5], [0.48, 0.72],
  [0.74, 0.2], [0.8, 0.5], [0.74, 0.8],
];

function useBoardTexture() {
  return useCanvasTexture(1600, 1000, (ctx, w, h) => {
    ctx.fillStyle = "#fbfcfd";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(19,34,87,0.035)";
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(220 + i * 230, 320 + ((i * 97) % 300), 170, 50, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = C.navy;
    ctx.font = display(70);
    ctx.textBaseline = "top";
    ctx.fillText("4-3-3", 70, 44);
    // scribbled notes from the TaBet model, top right
    ctx.fillStyle = C.marker;
    ctx.font = text(30, 600);
    ctx.textAlign = "right";
    ctx.fillText("P(x, y) = τ(x, y) · Pois(x; λ) · Pois(y; μ)", w - 70, 50);
    ctx.fillText("λ = α_home · β_away · γ", w - 70, 92);
    ctx.textAlign = "left";

    const px = 70;
    const py = 150;
    const pw = w - 140;
    const ph = h - 210;
    ctx.strokeStyle = C.marker;
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.strokeRect(px, py, pw, ph);
    ctx.beginPath();
    ctx.moveTo(px + pw / 2, py);
    ctx.lineTo(px + pw / 2, py + ph);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px + pw / 2, py + ph / 2, 100, 0, Math.PI * 2);
    ctx.stroke();
    for (const side of [0, 1]) {
      ctx.strokeRect(side ? px + pw - 190 : px, py + ph / 2 - 190, 190, 380);
      ctx.strokeRect(side ? px + pw - 75 : px, py + ph / 2 - 90, 75, 180);
    }

    // a dashed run and arrow
    ctx.setLineDash([20, 18]);
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(px + pw * 0.48, py + ph * 0.72);
    ctx.quadraticCurveTo(px + pw * 0.62, py + ph * 0.95, px + pw * 0.8, py + ph * 0.62);
    ctx.stroke();
    ctx.setLineDash([]);
    const ax = px + pw * 0.8;
    const ay = py + ph * 0.62;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax - 32, ay + 4);
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax - 8, ay + 32);
    ctx.stroke();

    ctx.textAlign = "center";
    FORMATION.forEach(([fx, fy], i) => {
      const x = px + pw * fx;
      const y = py + ph * fy;
      ctx.fillStyle = C.navy;
      ctx.beginPath();
      ctx.arc(x, y, 28, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = display(28);
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), x, y + 1);
      ctx.fillStyle = C.navy;
      ctx.font = text(32, 600);
      ctx.textBaseline = "top";
      ctx.fillText(site.skills[i] ?? "", x, y + 38);
    });
  });
}

/** A tactics board on wheels. On the Resume page it rolls a little closer. */
export function Whiteboard() {
  const tex = useBoardTexture();
  const t = useEased(useIsAt("/resume"), 2.6);
  const ref = useRef<Group>(null);
  useFrame(() => {
    if (ref.current) ref.current.position.z = smooth(t.current) * 0.5;
  });
  return (
    <Hotspot href="/resume" label="Tactics board" position={BOARD_POS} rotation={[0, BOARD_ROT, 0]} labelPosition={[0, CENTER_Y + BH / 2 + 0.3, 0.3]}>
      <group ref={ref}>
        <group position={[0, CENTER_Y, 0]}>
          <mesh castShadow>
            <boxGeometry args={[BW + 0.06, BH + 0.06, 0.04]} />
            <meshStandardMaterial color={C.steel} metalness={0.8} roughness={0.3} />
          </mesh>
          <mesh position={[0, 0, 0.021]}>
            <planeGeometry args={[BW, BH]} />
            <meshStandardMaterial map={tex} roughness={0.35} />
          </mesh>
          <mesh position={[0, -BH / 2 - 0.05, 0.05]}>
            <boxGeometry args={[1.0, 0.03, 0.08]} />
            <meshStandardMaterial color={C.steel} metalness={0.8} roughness={0.3} />
          </mesh>
          {[C.marker, C.navy, "#111"].map((color, i) => (
            <mesh key={i} position={[-0.25 + i * 0.16, -BH / 2 - 0.025, 0.06]} rotation-z={Math.PI / 2}>
              <cylinderGeometry args={[0.012, 0.012, 0.13, 12]} />
              <meshStandardMaterial color={color} roughness={0.4} />
            </mesh>
          ))}
        </group>
        {/* stand: two legs on wheeled feet */}
        {[-1, 1].map((s) => (
          <group key={s} position={[s * (BW / 2 - 0.1), 0, -0.06]}>
            <mesh position={[0, CENTER_Y / 2, 0]} castShadow>
              <boxGeometry args={[0.04, CENTER_Y, 0.04]} />
              <meshStandardMaterial color={C.steel} metalness={0.8} roughness={0.3} />
            </mesh>
            <mesh position={[0, 0.07, 0]}>
              <boxGeometry args={[0.05, 0.04, 0.6]} />
              <meshStandardMaterial color={C.steel} metalness={0.8} roughness={0.3} />
            </mesh>
            {[-0.27, 0.27].map((z) => (
              <mesh key={z} position={[0, 0.03, z]} rotation-z={Math.PI / 2}>
                <cylinderGeometry args={[0.03, 0.03, 0.03, 16]} />
                <meshStandardMaterial color="#222" roughness={0.6} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
    </Hotspot>
  );
}
