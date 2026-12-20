"use client";

import { site } from "@/content/site";
import { C, display, text, useCanvasTexture } from "./helpers";

export const ROOM = { H: 3.6, BACK: -5, FRONT: 12, HALF: 6 };
// The tunnel opening in the back wall
export const TUNNEL = { x: -4.7, width: 1.5, height: 2.6 };
const WAINSCOT = 1.15;

function Floor() {
  // Rubber tiles
  const tex = useCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      ctx.fillStyle = C.floor;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 4000; i++) {
        ctx.fillStyle = `rgba(255,255,255,${Math.random() * 0.025})`;
        ctx.fillRect(Math.random() * w, Math.random() * h, 2, 2);
      }
      ctx.strokeStyle = "rgba(0,0,0,0.35)";
      ctx.lineWidth = 3;
      for (let i = 0; i <= 2; i++) {
        ctx.beginPath();
        ctx.moveTo((i * w) / 2, 0);
        ctx.lineTo((i * w) / 2, h);
        ctx.moveTo(0, (i * h) / 2);
        ctx.lineTo(w, (i * h) / 2);
        ctx.stroke();
      }
    },
    [12, 17],
  );
  const depth = ROOM.FRONT - ROOM.BACK;
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0, (ROOM.FRONT + ROOM.BACK) / 2]} receiveShadow>
      <planeGeometry args={[ROOM.HALF * 2, depth]} />
      <meshStandardMaterial map={tex} roughness={0.8} metalness={0.05} />
    </mesh>
  );
}

function Crest() {
  const tex = useCanvasTexture(1024, 1024, (ctx, w) => {
    const c = w / 2;
    ctx.strokeStyle = C.lily;
    ctx.fillStyle = C.lily;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(c, c, 490, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c, c, 360, 0, Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = display(250);
    ctx.fillText(site.initials, c, c + 10);
    const ring = `${site.name.toUpperCase()}  ·  EST. 2026  ·  `;
    ctx.font = text(54, 600);
    const step = (Math.PI * 2) / ring.length;
    for (let i = 0; i < ring.length; i++) {
      const a = i * step - Math.PI / 2;
      ctx.save();
      ctx.translate(c + Math.cos(a) * 425, c + Math.sin(a) * 425);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillText(ring[i], 0, 0);
      ctx.restore();
    }
  });
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.003, 0.8]}>
      <planeGeometry args={[3.2, 3.2]} />
      <meshStandardMaterial map={tex} transparent roughness={0.8} depthWrite={false} />
    </mesh>
  );
}

function Motto() {
  const tex = useCanvasTexture(2048, 160, (ctx, w, h) => {
    ctx.fillStyle = C.navy;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = display(110);
    // Spaced-out letters
    const word = "AUDERE  EST  FACERE";
    ctx.letterSpacing = "18px";
    ctx.fillText(word, w / 2, h / 2);
  });
  return (
    <mesh position={[-0.75, 3.02, ROOM.BACK + 0.01]}>
      <planeGeometry args={[4.2, 0.33]} />
      <meshStandardMaterial map={tex} transparent roughness={0.9} />
    </mesh>
  );
}

/** A wall: light upper half, navy panelling below, with a white rule between. */
function Wall({
  length,
  position,
  rotation = [0, 0, 0],
}: {
  length: number;
  position: [number, number, number];
  rotation?: [number, number, number];
}) {
  const { H } = ROOM;
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, H / 2, 0]} receiveShadow>
        <planeGeometry args={[length, H]} />
        <meshStandardMaterial color={C.wall} roughness={0.9} />
      </mesh>
      <mesh position={[0, WAINSCOT / 2, 0.02]} receiveShadow>
        <boxGeometry args={[length, WAINSCOT, 0.04]} />
        <meshStandardMaterial color={C.navy} roughness={0.6} />
      </mesh>
      <mesh position={[0, WAINSCOT + 0.02, 0.045]}>
        <boxGeometry args={[length, 0.04, 0.03]} />
        <meshStandardMaterial color={C.lily} roughness={0.4} />
      </mesh>
    </group>
  );
}

function CeilingPanels() {
  const spots: [number, number][] = [];
  for (const x of [-3.6, 0, 3.6]) for (const z of [-3, 1]) spots.push([x, z]);
  return (
    <>
      {spots.map(([x, z]) => (
        <group key={`${x}${z}`} position={[x, ROOM.H - 0.01, z]}>
          <mesh rotation-x={Math.PI / 2}>
            <planeGeometry args={[0.8, 0.8]} />
            <meshStandardMaterial color="#0a0f1c" />
          </mesh>
          <mesh rotation-x={Math.PI / 2} position={[0, -0.005, 0]}>
            <planeGeometry args={[0.7, 0.7]} />
            <meshBasicMaterial color={[1.5, 1.55, 1.7]} toneMapped={false} />
          </mesh>
        </group>
      ))}
    </>
  );
}

export function Room() {
  const { H, BACK, FRONT, HALF } = ROOM;
  const depth = FRONT - BACK;
  const midZ = (FRONT + BACK) / 2;
  const tl = TUNNEL.x - TUNNEL.width / 2; // tunnel left edge
  const tr = TUNNEL.x + TUNNEL.width / 2;
  const leftW = tl + HALF;
  const rightW = HALF - tr;

  return (
    <group>
      <Floor />
      <Crest />

      {/* Back wall, split around the tunnel */}
      <Wall length={leftW} position={[-HALF + leftW / 2, 0, BACK]} />
      <Wall length={rightW} position={[HALF - rightW / 2, 0, BACK]} />
      <mesh position={[TUNNEL.x, TUNNEL.height + (H - TUNNEL.height) / 2, BACK]}>
        <planeGeometry args={[TUNNEL.width, H - TUNNEL.height]} />
        <meshStandardMaterial color={C.wall} roughness={0.9} />
      </mesh>
      {/* Side walls */}
      <Wall length={depth} position={[-HALF, 0, midZ]} rotation={[0, Math.PI / 2, 0]} />
      <Wall length={depth} position={[HALF, 0, midZ]} rotation={[0, -Math.PI / 2, 0]} />
      {/* Ceiling */}
      <mesh rotation-x={Math.PI / 2} position={[0, H, midZ]}>
        <planeGeometry args={[HALF * 2, depth]} />
        <meshStandardMaterial color={C.ceiling} roughness={1} />
      </mesh>
      <CeilingPanels />
      <Motto />
    </group>
  );
}
