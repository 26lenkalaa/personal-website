"use client";

import { AdditiveBlending } from "three";
import { C, rng, useCanvasTexture, useGlowTexture } from "./helpers";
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
    const r = rng(31);
    for (let i = 0; i < 1400; i++) {
      const x = r() * w;
      const top = h * 0.3 + (x / w) * h * 0.04;
      const y = top + r() * (horizon - top);
      ctx.fillStyle = r() < 0.5 ? "rgba(245,247,251,0.32)" : "rgba(30,50,120,0.9)";
      ctx.fillRect(x, y, 3, 3);
    }
    // floodlights: small and soft, not a white blob
    for (const x of [w * 0.12, w * 0.88]) {
      const glow = ctx.createRadialGradient(x, h * 0.12, 0, x, h * 0.12, 110);
      glow.addColorStop(0, "rgba(235,242,255,0.75)");
      glow.addColorStop(1, "rgba(235,242,255,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(x - 110, 0, 220, h * 0.3);
      ctx.fillStyle = "rgba(245,248,255,0.9)";
      ctx.fillRect(x - 28, h * 0.11, 56, 18);
    }
    // pitch with mowing stripes in perspective
    for (let i = 0; i < 10; i++) {
      const y0 = horizon + ((h - horizon) * (i / 10) ** 1.6);
      const y1 = horizon + ((h - horizon) * ((i + 1) / 10) ** 1.6);
      ctx.fillStyle = i % 2 ? "#2f8a52" : "#287a48";
      ctx.fillRect(0, y0, w, y1 - y0 + 1);
    }
    // floodlit haze hanging over the far side of the pitch
    const haze = ctx.createLinearGradient(0, horizon - 120, 0, horizon + 140);
    haze.addColorStop(0, "rgba(200,215,255,0)");
    haze.addColorStop(0.5, "rgba(200,215,255,0.22)");
    haze.addColorStop(1, "rgba(200,215,255,0)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, horizon - 120, w, 260);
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
      <meshBasicMaterial map={tex} color={[1.05, 1.05, 1.05]} toneMapped={false} />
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
          <meshBasicMaterial map={tex} transparent blending={AdditiveBlending} depthWrite={false} opacity={0.14} />
        </mesh>
      ))}
    </>
  );
}

/**
 * Padded navy wall panels, with the shading a narrow corridor gets baked in:
 * darker towards the floor and the ceiling, where little light reaches.
 */
function usePaddedWall() {
  return useCanvasTexture(
    512,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = C.navy;
      ctx.fillRect(0, 0, w, h);
      // two rows of padded panels per wall, each softly domed
      const cols = 4;
      const rows = 2;
      for (let c = 0; c < cols; c++) {
        for (let rr = 0; rr < rows; rr++) {
          const x = (c * w) / cols;
          const y = (rr * h) / rows;
          const g = ctx.createRadialGradient(x + w / cols / 2, y + h / rows / 2, 4, x + w / cols / 2, y + h / rows / 2, w / cols / 1.4);
          g.addColorStop(0, "rgba(255,255,255,0.05)");
          g.addColorStop(1, "rgba(0,0,0,0.12)");
          ctx.fillStyle = g;
          ctx.fillRect(x, y, w / cols, h / rows);
          ctx.fillStyle = "rgba(2,4,14,0.55)";
          ctx.fillRect(x, y, 2, h / rows);
          ctx.fillRect(x, y, w / cols, 2);
        }
      }
      const shade = (y0: number, y1: number, a: number) => {
        const g = ctx.createLinearGradient(0, y0, 0, y1);
        g.addColorStop(0, `rgba(2,4,14,${a})`);
        g.addColorStop(1, "rgba(2,4,14,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      };
      shade(h, h * 0.6, 0.55); // towards the floor
      shade(0, h * 0.25, 0.45); // towards the ceiling
    },
    [LEN / 1.6, 1],
    1,
  );
}

export function Tunnel() {
  const { width: w, height: h } = TUNNEL;
  const ribs = Array.from({ length: 6 }, (_, i) => -0.5 - i * 0.8);
  const padded = usePaddedWall();
  // the corridor floor, brightening towards the floodlit pitch at the far end
  const floorLight = useCanvasTexture(
    64,
    512,
    (ctx, cw, ch) => {
      const g = ctx.createLinearGradient(0, 0, 0, ch);
      g.addColorStop(0, "#5d6a8a"); // far end, by the pitch
      g.addColorStop(0.45, "#2a3247");
      g.addColorStop(1, "#161c2c"); // near the room
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cw, ch);
      // darker along both walls
      const side = ctx.createLinearGradient(0, 0, cw, 0);
      side.addColorStop(0, "rgba(4,6,16,0.5)");
      side.addColorStop(0.25, "rgba(4,6,16,0)");
      side.addColorStop(0.75, "rgba(4,6,16,0)");
      side.addColorStop(1, "rgba(4,6,16,0.5)");
      ctx.fillStyle = side;
      ctx.fillRect(0, 0, cw, ch);
    },
    undefined,
    1,
  );
  const glow = useGlowTexture();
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
      {/* brushed steel trim around the opening (it used to be a glowing outline) */}
      {[-1, 1].map((s) => (
        <mesh key={`e${s}`} position={[(s * w) / 2, h / 2, 0.095]}>
          <boxGeometry args={[0.025, h, 0.012]} />
          <meshStandardMaterial color={C.steel} metalness={0.9} roughness={0.35} />
        </mesh>
      ))}
      <mesh position={[0, h, 0.095]}>
        <boxGeometry args={[w + 0.025, 0.025, 0.012]} />
        <meshStandardMaterial color={C.steel} metalness={0.9} roughness={0.35} />
      </mesh>

      {/* Corridor. Its light is painted into the textures (unlit materials):
          real point lights here were computed for every surface in the room. */}
      <mesh position={[0, 0.001, -LEN / 2]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[w, LEN]} />
        <meshBasicMaterial map={floorLight} />
      </mesh>
      <mesh position={[0, h, -LEN / 2]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[w, LEN]} />
        <meshBasicMaterial color="#0a0f1e" />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * w) / 2, h / 2, -LEN / 2]} rotation-y={(-s * Math.PI) / 2}>
          <planeGeometry args={[LEN, h]} />
          <meshBasicMaterial map={padded} color={[0.62, 0.64, 0.72]} />
        </mesh>
      ))}
      {/* padded ribs and floor lights every 0.8m */}
      {ribs.map((z) => (
        <group key={z} position={[0, 0, z]}>
          {[-1, 1].map((s) => (
            <mesh key={s} position={[s * (w / 2 - 0.03), h / 2, 0]}>
              <boxGeometry args={[0.06, h, 0.12]} />
              <meshBasicMaterial color="#0a1230" />
            </mesh>
          ))}
          {/* recessed diffuser, and the light it throws on the ceiling around it */}
          <mesh position={[0, h - 0.004, 0]} rotation-x={Math.PI / 2}>
            <planeGeometry args={[w - 0.5, 0.06]} />
            <meshBasicMaterial color={[0.92, 0.94, 1.0]} toneMapped={false} />
          </mesh>
          {[-1, 1].map((side) => (
            <mesh key={`g${side}`} position={[0, h - 0.003, side * 0.16]} rotation-x={Math.PI / 2} rotation-z={side > 0 ? Math.PI : 0}>
              <planeGeometry args={[w - 0.3, 0.3]} />
              <meshBasicMaterial map={glow} color="#cdd9ff" transparent opacity={0.12} blending={AdditiveBlending} depthWrite={false} />
            </mesh>
          ))}
          {[-1, 1].map((s) => (
            <mesh key={`f${s}`} position={[s * (w / 2 - 0.12), 0.006, 0]} rotation-x={-Math.PI / 2}>
              <planeGeometry args={[0.06, 0.06]} />
              <meshBasicMaterial color={[0.6, 0.66, 0.8]} toneMapped={false} />
            </mesh>
          ))}
        </group>
      ))}
      <LightSpill />
      <Stadium />
    </Hotspot>
  );
}
