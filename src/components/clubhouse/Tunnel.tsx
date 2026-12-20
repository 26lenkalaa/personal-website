"use client";

import { AdditiveBlending } from "three";
import { C, useCanvasTexture } from "./helpers";
import { Hotspot } from "./Hotspot";
import { Sign } from "./Sign";
import { ROOM, TUNNEL } from "./Room";

const LEN = 5;

/** The view at the end of the tunnel: a floodlit stadium at night. */
function Stadium() {
  const tex = useCanvasTexture(768, 1024, (ctx, w, h) => {
    const horizon = h * 0.58;
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, "#0d1a45");
    sky.addColorStop(1, "#5b79c9");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizon);
    // stands
    ctx.fillStyle = "#152455";
    ctx.beginPath();
    ctx.moveTo(0, h * 0.3);
    ctx.lineTo(w, h * 0.34);
    ctx.lineTo(w, horizon);
    ctx.lineTo(0, horizon);
    ctx.fill();
    // crowd
    for (let i = 0; i < 1400; i++) {
      const x = Math.random() * w;
      const top = h * 0.3 + (x / w) * h * 0.04;
      const y = top + Math.random() * (horizon - top);
      ctx.fillStyle = Math.random() < 0.5 ? "rgba(245,247,251,0.45)" : "rgba(30,50,120,0.9)";
      ctx.fillRect(x, y, 3, 3);
    }
    // floodlights
    for (const x of [w * 0.12, w * 0.88]) {
      const glow = ctx.createRadialGradient(x, h * 0.12, 0, x, h * 0.12, 160);
      glow.addColorStop(0, "rgba(255,255,255,1)");
      glow.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(x - 160, 0, 320, h * 0.3);
      ctx.fillStyle = "#fff";
      ctx.fillRect(x - 40, h * 0.1, 80, 34);
    }
    // pitch with mowing stripes in perspective
    for (let i = 0; i < 10; i++) {
      const y0 = horizon + ((h - horizon) * (i / 10) ** 1.6);
      const y1 = horizon + ((h - horizon) * ((i + 1) / 10) ** 1.6);
      ctx.fillStyle = i % 2 ? "#47b86a" : "#3aa65c";
      ctx.fillRect(0, y0, w, y1 - y0 + 1);
    }
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, horizon + 12);
    ctx.lineTo(w, horizon + 12);
    ctx.stroke();
  });
  return (
    <mesh position={[0, TUNNEL.height / 2, -LEN]}>
      <planeGeometry args={[TUNNEL.width, TUNNEL.height]} />
      <meshBasicMaterial map={tex} color={[1.15, 1.15, 1.15]} toneMapped={false} />
    </mesh>
  );
}

/** Soft light spilling in from the pitch. */
function LightSpill() {
  const tex = useCanvasTexture(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h, 0, w / 2, h, h);
    g.addColorStop(0, "rgba(220,235,255,0.55)");
    g.addColorStop(1, "rgba(220,235,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  return (
    <>
      {[1.2, 2.6, 3.8].map((z) => (
        <mesh key={z} position={[0, TUNNEL.height / 2, -z]}>
          <planeGeometry args={[TUNNEL.width, TUNNEL.height]} />
          <meshBasicMaterial map={tex} transparent blending={AdditiveBlending} depthWrite={false} opacity={0.35} />
        </mesh>
      ))}
    </>
  );
}

export function Tunnel() {
  const { width: w, height: h } = TUNNEL;
  const ribs = Array.from({ length: 6 }, (_, i) => -0.5 - i * 0.8);
  return (
    <Hotspot href="/contact" label="the tunnel" position={[TUNNEL.x, 0, ROOM.BACK]} labelPosition={[0, h + 0.7, 0.4]}>
      {/* Inside the hotspot, like the other signs, so clicking it opens Contact too. */}
      <Sign text="CONTACT" width={1.1} height={0.22} position={[0, 2.8, 0.03]} />
      {/* Portal frame */}
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * (w + 0.16)) / 2, h / 2, 0.04]} castShadow>
          <boxGeometry args={[0.16, h, 0.1]} />
          <meshStandardMaterial color={C.navy} roughness={0.5} />
        </mesh>
      ))}
      <mesh position={[0, h + 0.08, 0.04]}>
        <boxGeometry args={[w + 0.32, 0.16, 0.1]} />
        <meshStandardMaterial color={C.navy} roughness={0.5} />
      </mesh>
      {/* LED edge around the opening */}
      {[-1, 1].map((s) => (
        <mesh key={`e${s}`} position={[(s * w) / 2, h / 2, 0.1]}>
          <boxGeometry args={[0.02, h, 0.01]} />
          <meshBasicMaterial color={[1.0, 1.04, 1.15]} toneMapped={false} />
        </mesh>
      ))}
      <mesh position={[0, h, 0.1]}>
        <boxGeometry args={[w, 0.02, 0.01]} />
        <meshBasicMaterial color={[1.0, 1.04, 1.15]} toneMapped={false} />
      </mesh>

      {/* Corridor */}
      <mesh position={[0, 0.001, -LEN / 2]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[w, LEN]} />
        <meshStandardMaterial color="#1c2436" roughness={0.6} />
      </mesh>
      <mesh position={[0, h, -LEN / 2]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[w, LEN]} />
        <meshStandardMaterial color="#0b1122" />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * w) / 2, h / 2, -LEN / 2]} rotation-y={(-s * Math.PI) / 2}>
          <planeGeometry args={[LEN, h]} />
          <meshStandardMaterial color={C.navy} roughness={0.85} />
        </mesh>
      ))}
      {/* padded ribs and floor lights every 0.8m */}
      {ribs.map((z) => (
        <group key={z} position={[0, 0, z]}>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * (w / 2 - 0.03), h / 2, 0]}>
              <boxGeometry args={[0.06, h, 0.12]} />
              <meshStandardMaterial color={C.navyDeep} roughness={0.7} />
            </mesh>
          ))}
          <mesh position={[0, h - 0.02, 0]}>
            <boxGeometry args={[w - 0.2, 0.02, 0.05]} />
            <meshBasicMaterial color={[1.0, 1.03, 1.12]} toneMapped={false} />
          </mesh>
          {[-1, 1].map((s) => (
            <mesh key={`f${s}`} position={[s * (w / 2 - 0.12), 0.006, 0]} rotation-x={-Math.PI / 2}>
              <planeGeometry args={[0.08, 0.08]} />
              <meshBasicMaterial color={[0.85, 0.92, 1.1]} toneMapped={false} />
            </mesh>
          ))}
        </group>
      ))}
      <LightSpill />
      <Stadium />
      <pointLight position={[0, 1.8, -LEN + 0.8]} intensity={5} distance={7} color="#dfeaff" />
      <pointLight position={[0, 1.8, -1.2]} intensity={1.5} distance={3} color="#dfeaff" />
    </Hotspot>
  );
}
