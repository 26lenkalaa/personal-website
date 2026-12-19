"use client";

import { site } from "@/content/site";
import { C, body, display, useCanvasTexture } from "./helpers";

const H = 3.8; // ceiling height
const BACK = -5;
const FRONT = 7;
// The tunnel opening in the back wall
const TX = -4.4;
const TW = 1.4;
const TH = 2.6;

function Crest() {
  const tex = useCanvasTexture(1024, 1024, (ctx, w) => {
    const c = w / 2;
    ctx.strokeStyle = C.chalk;
    ctx.fillStyle = C.chalk;
    ctx.globalAlpha = 0.85;
    ctx.lineWidth = 10;
    ctx.beginPath();
    ctx.arc(c, c, 490, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(c, c, 330, 0, Math.PI * 2);
    ctx.stroke();

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `300px ${display()}`;
    ctx.fillText(site.initials, c, c - 20);
    ctx.font = `600 70px ${body()}`;
    ctx.fillText("F · C", c, c + 190);

    // Text around the ring
    const ring = "THE CLUBHOUSE  ★  EST. 2026  ★  ";
    ctx.font = `600 64px ${body()}`;
    const step = (Math.PI * 2) / ring.length;
    for (let i = 0; i < ring.length; i++) {
      const a = i * step - Math.PI / 2;
      ctx.save();
      ctx.translate(c + Math.cos(a) * 410, c + Math.sin(a) * 410);
      ctx.rotate(a + Math.PI / 2);
      ctx.fillText(ring[i], 0, 0);
      ctx.restore();
    }
  });
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.003, 1.2]} receiveShadow>
      <planeGeometry args={[3.4, 3.4]} />
      <meshStandardMaterial map={tex} transparent roughness={0.8} depthWrite={false} />
    </mesh>
  );
}

function Motto() {
  const tex = useCanvasTexture(2048, 256, (ctx, w, h) => {
    ctx.fillStyle = C.chalk;
    ctx.globalAlpha = 0.9;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = `170px ${display()}`;
    ctx.fillText("PLAY  ·  BUILD  ·  REPEAT", w / 2, h / 2);
  });
  return (
    <mesh position={[-5.99, 3.15, -1.6]} rotation-y={Math.PI / 2}>
      <planeGeometry args={[4.4, 0.55]} />
      <meshStandardMaterial map={tex} transparent roughness={0.9} />
    </mesh>
  );
}

function Wall({
  size,
  position,
  rotation = [0, 0, 0],
}: {
  size: [number, number];
  position: [number, number, number];
  rotation?: [number, number, number];
}) {
  return (
    <mesh position={position} rotation={rotation} receiveShadow>
      <planeGeometry args={size} />
      <meshStandardMaterial color={C.wall} roughness={0.95} />
    </mesh>
  );
}

function Stripe({
  length,
  position,
  rotation = [0, 0, 0],
}: {
  length: number;
  position: [number, number, number];
  rotation?: [number, number, number];
}) {
  return (
    <mesh position={position} rotation={rotation}>
      <boxGeometry args={[length, 0.07, 0.02]} />
      <meshBasicMaterial color={[2.2, 0.55, 0.2]} toneMapped={false} />
    </mesh>
  );
}

export function Room() {
  const depth = FRONT - BACK;
  const midZ = (FRONT + BACK) / 2;
  const leftPieceW = TX - TW / 2 + 6;
  const rightPieceW = 6 - (TX + TW / 2);

  return (
    <group>
      {/* Floor */}
      <mesh rotation-x={-Math.PI / 2} position={[0, 0, midZ]} receiveShadow>
        <planeGeometry args={[12, depth]} />
        <meshStandardMaterial color={C.floor} roughness={0.85} metalness={0.1} />
      </mesh>
      <Crest />

      {/* Back wall, in three pieces around the tunnel */}
      <Wall size={[leftPieceW, H]} position={[-6 + leftPieceW / 2, H / 2, BACK]} />
      <Wall size={[rightPieceW, H]} position={[6 - rightPieceW / 2, H / 2, BACK]} />
      <Wall size={[TW, H - TH]} position={[TX, TH + (H - TH) / 2, BACK]} />
      {/* Side walls */}
      <Wall size={[depth, H]} position={[-6, H / 2, midZ]} rotation={[0, Math.PI / 2, 0]} />
      <Wall size={[depth, H]} position={[6, H / 2, midZ]} rotation={[0, -Math.PI / 2, 0]} />
      {/* Ceiling */}
      <mesh rotation-x={Math.PI / 2} position={[0, H, midZ]}>
        <planeGeometry args={[12, depth]} />
        <meshStandardMaterial color="#0c111c" roughness={1} />
      </mesh>

      {/* Darker skirting band along the bottom of the walls */}
      <mesh position={[6 - rightPieceW / 2, 0.35, BACK + 0.005]}>
        <planeGeometry args={[rightPieceW, 0.7]} />
        <meshStandardMaterial color={C.wallLow} roughness={1} />
      </mesh>

      {/* Kit-colored stripe around the room */}
      <Stripe length={leftPieceW} position={[-6 + leftPieceW / 2, 2.85, BACK + 0.02]} />
      <Stripe length={rightPieceW} position={[6 - rightPieceW / 2, 2.85, BACK + 0.02]} />
      <Stripe length={depth} position={[-5.98, 2.85, midZ]} rotation={[0, Math.PI / 2, 0]} />
      <Stripe length={depth} position={[5.98, 2.85, midZ]} rotation={[0, -Math.PI / 2, 0]} />

      {/* Ceiling light strips */}
      {[-3, 0, 3].map((z) => (
        <mesh key={z} position={[0, H - 0.03, z]}>
          <boxGeometry args={[4, 0.04, 0.16]} />
          <meshBasicMaterial color={[3, 2.6, 2]} toneMapped={false} />
        </mesh>
      ))}

      <Motto />
    </group>
  );
}

export const TUNNEL = { x: TX, width: TW, height: TH, back: BACK };
