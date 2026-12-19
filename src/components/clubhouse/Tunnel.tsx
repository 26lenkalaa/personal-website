"use client";

import { C, display, useCanvasTexture } from "./helpers";
import { Hotspot } from "./Hotspot";
import { TUNNEL } from "./Room";

const LEN = 4;

function PitchGlow() {
  // What you see at the end of the tunnel: floodlit sky over a striped pitch.
  const tex = useCanvasTexture(512, 512, (ctx, w, h) => {
    const sky = ctx.createLinearGradient(0, 0, 0, h * 0.6);
    sky.addColorStop(0, "#ffffff");
    sky.addColorStop(1, "#dff3ff");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h * 0.6);
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? "#4cc46f" : "#3cb05e";
      ctx.fillRect(0, h * 0.6 + (i * h * 0.4) / 8, w, (h * 0.4) / 8 + 1);
    }
  });
  return (
    <mesh position={[0, TUNNEL.height / 2, -LEN]}>
      <planeGeometry args={[TUNNEL.width, TUNNEL.height]} />
      <meshBasicMaterial map={tex} color={[2.4, 2.4, 2.4]} toneMapped={false} />
    </mesh>
  );
}

function Sign() {
  const tex = useCanvasTexture(1024, 200, (ctx, w, h) => {
    ctx.fillStyle = C.kit;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = C.chalk;
    ctx.font = `120px ${display()}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("TO THE PITCH  →", w / 2, h / 2 + 4);
  });
  return (
    <mesh position={[0, TUNNEL.height + 0.3, 0.02]}>
      <planeGeometry args={[1.6, 0.31]} />
      <meshStandardMaterial map={tex} emissiveMap={tex} emissive="#ffffff" emissiveIntensity={0.6} />
    </mesh>
  );
}

export function Tunnel() {
  const { width: w, height: h } = TUNNEL;
  return (
    <Hotspot
      href="/contact"
      label="Walk out"
      sub="Contact"
      position={[TUNNEL.x, 0, TUNNEL.back]}
      labelPosition={[0, h + 0.8, 0.4]}
    >
      {/* Corridor */}
      <mesh position={[0, 0.001, -LEN / 2]} rotation-x={-Math.PI / 2} receiveShadow>
        <planeGeometry args={[w, LEN]} />
        <meshStandardMaterial color="#1b2230" roughness={0.6} />
      </mesh>
      <mesh position={[0, h, -LEN / 2]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[w, LEN]} />
        <meshStandardMaterial color="#0d121c" />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * w) / 2, h / 2, -LEN / 2]} rotation-y={(-s * Math.PI) / 2}>
          <planeGeometry args={[LEN, h]} />
          <meshStandardMaterial color="#202a3d" roughness={0.9} />
        </mesh>
      ))}
      {/* Painted lane lines leading out */}
      {[-1, 1].map((s) => (
        <mesh key={`l${s}`} position={[s * 0.45, 0.004, -LEN / 2 + 0.6]} rotation-x={-Math.PI / 2}>
          <planeGeometry args={[0.04, LEN + 1.2]} />
          <meshStandardMaterial color={C.chalk} transparent opacity={0.6} />
        </mesh>
      ))}
      <PitchGlow />
      <pointLight position={[0, 1.6, -LEN + 0.6]} intensity={6} distance={7} color="#e6fff0" />
      <Sign />
    </Hotspot>
  );
}
