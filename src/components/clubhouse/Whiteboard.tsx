"use client";

import { site } from "@/content/site";
import { C, body, display, useCanvasTexture } from "./helpers";
import { Hotspot } from "./Hotspot";

const BW = 2.6;
const BH = 1.5;

// 4-3-3, attacking to the right. [x, y] as fractions of the pitch.
const FORMATION: [number, number][] = [
  [0.07, 0.5],
  [0.25, 0.15],
  [0.22, 0.38],
  [0.22, 0.62],
  [0.25, 0.85],
  [0.48, 0.28],
  [0.44, 0.5],
  [0.48, 0.72],
  [0.74, 0.2],
  [0.8, 0.5],
  [0.74, 0.8],
];

function useBoardTexture() {
  return useCanvasTexture(1560, 900, (ctx, w, h) => {
    ctx.fillStyle = "#f7f7f4";
    ctx.fillRect(0, 0, w, h);
    // faint smudges
    ctx.fillStyle = "rgba(40,60,120,0.04)";
    for (let i = 0; i < 6; i++) {
      ctx.beginPath();
      ctx.ellipse(200 + i * 230, 300 + ((i * 97) % 300), 160, 50, 0.3, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = "#10131c";
    ctx.font = `86px ${display()}`;
    ctx.textBaseline = "top";
    ctx.fillText("GAME PLAN", 60, 34);
    ctx.font = `600 30px ${body()}`;
    ctx.fillStyle = C.kit;
    ctx.fillText("CLICK FOR THE FULL TEAM SHEET (RESUME)", 470, 70);

    // Pitch
    const px = 60;
    const py = 150;
    const pw = w - 120;
    const ph = h - 200;
    ctx.strokeStyle = C.marker;
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.strokeRect(px, py, pw, ph);
    ctx.beginPath();
    ctx.moveTo(px + pw / 2, py);
    ctx.lineTo(px + pw / 2, py + ph);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px + pw / 2, py + ph / 2, 90, 0, Math.PI * 2);
    ctx.stroke();
    for (const side of [0, 1]) {
      const bx = side ? px + pw - 180 : px;
      ctx.strokeRect(bx, py + ph / 2 - 170, 180, 340);
      const gx = side ? px + pw - 70 : px;
      ctx.strokeRect(gx, py + ph / 2 - 80, 70, 160);
    }

    // Dashed run from midfield to the striker
    ctx.setLineDash([18, 16]);
    ctx.strokeStyle = C.kit;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(px + pw * 0.48, py + ph * 0.72);
    ctx.quadraticCurveTo(px + pw * 0.62, py + ph * 0.95, px + pw * 0.8, py + ph * 0.62);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath();
    const ax = px + pw * 0.8;
    const ay = py + ph * 0.62;
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax - 30, ay + 4);
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax - 8, ay + 30);
    ctx.stroke();

    // Players labelled with skills
    ctx.textAlign = "center";
    FORMATION.forEach(([fx, fy], i) => {
      const x = px + pw * fx;
      const y = py + ph * fy;
      ctx.fillStyle = i === 0 ? C.gold : C.kit;
      ctx.beginPath();
      ctx.arc(x, y, 26, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.font = `30px ${display()}`;
      ctx.textBaseline = "middle";
      ctx.fillText(String(i + 1), x, y + 2);
      ctx.fillStyle = "#10131c";
      ctx.font = `700 30px ${body()}`;
      ctx.textBaseline = "top";
      ctx.fillText(site.skills[i] ?? "", x, y + 34);
    });
  });
}

export function Whiteboard() {
  const tex = useBoardTexture();
  return (
    <Hotspot
      href="/resume"
      label="Tactics board"
      sub="Resume"
      position={[6 - 0.04, 1.65, -1.6]}
      rotation={[0, -Math.PI / 2, 0]}
      labelPosition={[0, BH / 2 + 0.35, 0.4]}
    >
      <mesh castShadow>
        <boxGeometry args={[BW + 0.08, BH + 0.08, 0.04]} />
        <meshStandardMaterial color="#c3c8d0" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0, 0.021]}>
        <planeGeometry args={[BW, BH]} />
        <meshStandardMaterial map={tex} roughness={0.35} />
      </mesh>
      {/* Marker tray */}
      <mesh position={[0, -BH / 2 - 0.05, 0.06]}>
        <boxGeometry args={[1.2, 0.03, 0.1]} />
        <meshStandardMaterial color="#c3c8d0" metalness={0.8} roughness={0.3} />
      </mesh>
      {[C.marker, C.kit, "#10131c"].map((color, i) => (
        <mesh key={color} position={[-0.3 + i * 0.18, -BH / 2 - 0.02, 0.07]} rotation-z={Math.PI / 2}>
          <cylinderGeometry args={[0.012, 0.012, 0.14, 12]} />
          <meshStandardMaterial color={color} roughness={0.4} />
        </mesh>
      ))}
    </Hotspot>
  );
}
