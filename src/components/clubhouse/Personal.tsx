"use client";

import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { Vector2, type CanvasTexture } from "three";
import { C, display, text, useCanvasTexture } from "./helpers";
import { Hotspot } from "./Hotspot";
import { ROOM } from "./Room";
import { CABINET_X } from "./TrophyCabinet";

/**
 * Things in the room that are specifically mine: a TV running my TaBet
 * forecasts, my laptop on the bench, and a flask from the lab.
 */

const TV_W = 1.25;
const TV_H = 0.72;

function drawForecast(ctx: CanvasRenderingContext2D, w: number, h: number, tick: number) {
  ctx.fillStyle = "#0a1230";
  ctx.fillRect(0, 0, w, h);
  // top bar
  ctx.fillStyle = "#132257";
  ctx.fillRect(0, 0, w, 70);
  ctx.fillStyle = C.lily;
  ctx.font = display(38);
  ctx.textBaseline = "middle";
  ctx.fillText("TaBet", 30, 36);
  ctx.font = text(22, 500);
  ctx.fillStyle = "rgba(245,247,251,0.6)";
  ctx.fillText("Premier League forecasts", 150, 37);
  // live dot
  ctx.fillStyle = tick % 2 ? "#7fb2ff" : "#3d6fd1";
  ctx.beginPath();
  ctx.arc(w - 120, 36, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = C.lily;
  ctx.font = text(22, 600);
  ctx.fillText("LIVE", w - 100, 37);

  // fixture
  ctx.textAlign = "center";
  ctx.font = display(56);
  ctx.fillStyle = C.lily;
  ctx.fillText("TOTTENHAM", w * 0.27, 150);
  ctx.fillText("ARSENAL", w * 0.73, 150);
  ctx.font = text(26, 500);
  ctx.fillStyle = "rgba(245,247,251,0.55)";
  ctx.fillText("vs", w / 2, 150);
  ctx.fillText("xG 1.62", w * 0.27, 200);
  ctx.fillText("xG 1.41", w * 0.73, 200);

  // win / draw / loss bar
  const probs = [0.43, 0.26, 0.31];
  const colors = [C.lily, "#5b6b9c", "#7fb2ff"];
  const labels = ["Spurs", "Draw", "Arsenal"];
  let x = 40;
  const barW = w - 80;
  probs.forEach((p, i) => {
    ctx.fillStyle = colors[i];
    ctx.fillRect(x, 250, barW * p - 4, 44);
    ctx.fillStyle = i === 0 ? "#0a1230" : C.lily;
    ctx.font = text(24, 700);
    ctx.fillText(`${labels[i]} ${Math.round(p * 100)}%`, x + (barW * p) / 2, 273);
    x += barW * p;
  });

  // a little calibration chart
  ctx.textAlign = "left";
  ctx.strokeStyle = "rgba(245,247,251,0.15)";
  ctx.lineWidth = 2;
  ctx.strokeRect(40, 330, 360, 90);
  ctx.strokeStyle = "#7fb2ff";
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i <= 30; i++) {
    const px = 40 + i * 12;
    const py = 400 - i * 2 + Math.sin(i * 0.8 + tick * 0.3) * 8;
    if (i === 0) ctx.moveTo(px, py);
    else ctx.lineTo(px, py);
  }
  ctx.stroke();
  ctx.fillStyle = "rgba(245,247,251,0.6)";
  ctx.font = text(22, 500);
  ctx.fillText("Log loss vs closing odds", 430, 360);
  ctx.fillStyle = C.lily;
  ctx.font = display(44);
  ctx.fillText("+0.008", 430, 405);
}

/** A wall TV above the trophy cabinet, cycling through a TaBet forecast. */
function TV() {
  const tex = useCanvasTexture(1024, 460, (ctx, w, h) => drawForecast(ctx, w, h, 0), undefined, 1.25);
  // Held in a ref so the frame loop can redraw it in place.
  const texRef = useRef<CanvasTexture>(tex as CanvasTexture);
  const last = useRef(0);
  useFrame((state) => {
    // redraw once a second so the live dot blinks and the chart drifts
    const tick = Math.floor(state.clock.elapsedTime);
    if (tick === last.current) return;
    last.current = tick;
    const t = texRef.current;
    const canvas = t.image as HTMLCanvasElement;
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(canvas.width / 1024, 0, 0, canvas.height / 460, 0, 0);
    ctx.textAlign = "left";
    drawForecast(ctx, 1024, 460, tick);
    t.needsUpdate = true;
  });
  return (
    <Hotspot
      href="/projects/tabet"
      label="TaBet, live"
      position={[CABINET_X, 2.88, ROOM.BACK + 0.06]}
      labelPosition={[0, TV_H / 2 + 0.2, 0.2]}
    >
      <RoundedBox args={[TV_W + 0.05, TV_H + 0.05, 0.05]} radius={0.012}>
        <meshStandardMaterial color="#05070d" roughness={0.3} metalness={0.4} />
      </RoundedBox>
      <mesh position={[0, 0, 0.026]}>
        <planeGeometry args={[TV_W, TV_H]} />
        <meshBasicMaterial map={tex} color={[0.95, 0.95, 0.95]} toneMapped={false} />
      </mesh>
    </Hotspot>
  );
}

function drawCode(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#0d1326";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#18203a";
  ctx.fillRect(0, 0, w, 34);
  ctx.fillStyle = "rgba(245,247,251,0.7)";
  ctx.font = "500 18px Menlo, monospace";
  ctx.textBaseline = "middle";
  ctx.fillText("tabet / model / dixon_coles.py", 20, 18);
  const lines: [string, string][] = [
    ["#7fb2ff", "def fit(matches, xi=0.0019):"],
    ["#9aa6c8", '    """Time-weighted Dixon-Coles."""'],
    ["#f5f7fb", "    attack, defence = init_params(teams)"],
    ["#f5f7fb", "    for m in matches:"],
    ["#f5f7fb", "        w = exp(-xi * m.days_ago)"],
    ["#f5f7fb", "        lam = attack[m.home] * defence[m.away]"],
    ["#f5f7fb", "        mu = attack[m.away] * defence[m.home]"],
    ["#c9a55a", "        ll += w * log(tau(m, lam, mu, rho))"],
    ["#f5f7fb", "    return optimize(-ll)"],
    ["#9aa6c8", ""],
    ["#9aa6c8", "# 247 passed in 4.81s"],
  ];
  ctx.font = "500 20px Menlo, monospace";
  lines.forEach(([color, line], i) => {
    ctx.fillStyle = "rgba(245,247,251,0.25)";
    ctx.fillText(String(i + 1).padStart(2, " "), 16, 62 + i * 30);
    ctx.fillStyle = color;
    ctx.fillText(line, 56, 62 + i * 30);
  });
}

/** My laptop, open on the bench in front of my locker. */
function Laptop({ position }: { position: [number, number, number] }) {
  const screen = useCanvasTexture(640, 400, drawCode);
  return (
    <group position={position} rotation-y={0.25}>
      <RoundedBox args={[0.34, 0.012, 0.23]} radius={0.004} position={[0, 0.006, 0]} castShadow>
        <meshStandardMaterial color="#b9c0cc" metalness={0.8} roughness={0.35} />
      </RoundedBox>
      <mesh position={[0, 0.0125, 0.02]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.3, 0.14]} />
        <meshStandardMaterial color="#1b1f28" roughness={0.6} />
      </mesh>
      <group position={[0, 0.012, -0.112]} rotation-x={-0.32}>
        <RoundedBox args={[0.34, 0.22, 0.008]} radius={0.004} position={[0, 0.11, 0]} castShadow>
          <meshStandardMaterial color="#b9c0cc" metalness={0.8} roughness={0.35} />
        </RoundedBox>
        <mesh position={[0, 0.11, 0.0045]}>
          <planeGeometry args={[0.32, 0.2]} />
          <meshBasicMaterial map={screen} color={[0.95, 0.95, 0.95]} toneMapped={false} />
        </mesh>
      </group>
    </group>
  );
}

/** An Erlenmeyer flask, a souvenir from the lab. */
function Flask({ position }: { position: [number, number, number] }) {
  const glass = [
    [0.0, 0], [0.07, 0], [0.075, 0.01], [0.072, 0.03], [0.03, 0.13], [0.02, 0.15], [0.02, 0.2], [0.024, 0.205],
  ].map(([x, y]) => new Vector2(x, y));
  const liquid = [[0, 0.004], [0.066, 0.004], [0.06, 0.05], [0, 0.05]].map(([x, y]) => new Vector2(x, y));
  return (
    <group position={position}>
      <mesh>
        <latheGeometry args={[glass, 32]} />
        <meshPhysicalMaterial color="#e8f1ff" transparent opacity={0.28} roughness={0.05} metalness={0} side={2} />
      </mesh>
      <mesh>
        <latheGeometry args={[liquid, 32]} />
        <meshStandardMaterial color="#5f8fe8" transparent opacity={0.8} roughness={0.2} emissive="#2b4fa0" emissiveIntensity={0.3} />
      </mesh>
    </group>
  );
}

export function Personal() {
  return (
    <>
      <TV />
      {/* on the bench, in front of locker 19 */}
      <Laptop position={[-0.22, 0.525, ROOM.BACK + 0.92]} />
    </>
  );
}

export { Flask };
