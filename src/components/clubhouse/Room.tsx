"use client";

import { useLayoutEffect, useRef } from "react";
import { AdditiveBlending, Matrix4, type InstancedMesh } from "three";
import { site } from "@/content/site";
import {
  C,
  display,
  rng,
  text,
  useCanvasTexture,
  useGlowTexture,
  usePlasterTexture,
  useWoodTexture,
} from "./helpers";

export const ROOM = { H: 3.4, BACK: -5, FRONT: 9, HALF: 4.3 };
// The tunnel opening in the back wall
export const TUNNEL = { x: -3.4, width: 1.2, height: 2.5 };
const WAINSCOT = 1.15;

/** Polished resin floor. */
function Floor() {
  const tex = useCanvasTexture(
    1024,
    1024,
    (ctx, w, h) => {
      const r = rng(11);
      ctx.fillStyle = C.floor;
      ctx.fillRect(0, 0, w, h);
      // terrazzo-style flecks
      for (let i = 0; i < 9000; i++) {
        const v = r();
        ctx.fillStyle =
          v < 0.6 ? `rgba(255,255,255,${0.02 + r() * 0.05})` : v < 0.85 ? "rgba(10,14,30,0.18)" : "rgba(127,178,255,0.06)";
        const s = 1 + r() * 2.5;
        ctx.fillRect(r() * w, r() * h, s, s);
      }
      // large slab seams
      ctx.strokeStyle = "rgba(0,0,0,0.28)";
      ctx.lineWidth = 2;
      ctx.strokeRect(0, 0, w, h);
    },
    [6, 8.5],
  );
  const depth = ROOM.FRONT - ROOM.BACK;
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0, (ROOM.FRONT + ROOM.BACK) / 2]} receiveShadow>
      <planeGeometry args={[ROOM.HALF * 2, depth]} />
      {/* Satin resin: picks up soft highlights from the environment. A true
          reflector re-rendered the whole room every frame and was the single
          biggest cost on the page. */}
      <meshStandardMaterial map={tex} roughness={0.62} metalness={0.08} envMapIntensity={1.1} />
    </mesh>
  );
}

function Crest() {
  const tex = useCanvasTexture(
    1024,
    1024,
    (ctx, w) => {
    const c = w / 2;
    ctx.strokeStyle = C.lily;
    ctx.fillStyle = C.lily;
    ctx.globalAlpha = 0.75;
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
    },
    undefined,
    1.5,
  );
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.004, -0.6]}>
      <planeGeometry args={[2.6, 2.6]} />
      <meshStandardMaterial map={tex} transparent roughness={0.6} depthWrite={false} />
    </mesh>
  );
}

function Motto() {
  const tex = useCanvasTexture(2048, 160, (ctx, w, h) => {
    ctx.fillStyle = C.navy;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = display(96);
    ctx.letterSpacing = "14px";
    // Pascal. Squeezed to fit if the line is wider than the wall space.
    const line = "MAN IS BUT A THINKING REED";
    const width = ctx.measureText(line).width;
    ctx.translate(w / 2, h / 2);
    if (width > w * 0.96) ctx.scale((w * 0.96) / width, 1);
    ctx.fillText(line, 0, 0);
  });
  return (
    <mesh position={[0, 2.86, ROOM.BACK + 0.012]}>
      <planeGeometry args={[4.2, 0.33]} />
      {/* no depth write, so the cove glow behind still shows through around the letters */}
      <meshStandardMaterial map={tex} transparent roughness={0.9} depthWrite={false} />
    </mesh>
  );
}

/** Navy acoustic slats over a dark felt backing. */
function Slats({ length }: { length: number }) {
  const ref = useRef<InstancedMesh>(null);
  const pitch = 0.075;
  const count = Math.max(1, Math.floor(length / pitch));
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new Matrix4();
    const step = length / count;
    for (let i = 0; i < count; i++) {
      m.makeTranslation(-length / 2 + (i + 0.5) * step, WAINSCOT / 2, 0.035);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
  }, [length, count]);
  return (
    <>
      <mesh position={[0, WAINSCOT / 2, 0.012]}>
        <planeGeometry args={[length, WAINSCOT]} />
        <meshStandardMaterial color="#070c22" roughness={1} />
      </mesh>
      <instancedMesh ref={ref} args={[undefined, undefined, count]} receiveShadow>
        <boxGeometry args={[0.048, WAINSCOT, 0.03]} />
        <meshStandardMaterial color={C.navy} roughness={0.5} />
      </instancedMesh>
    </>
  );
}

/** A wall: plaster above, slatted navy panelling below with an oak rail, and a glow at the top. */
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
  const plaster = usePlasterTexture(C.wall, [Math.max(1, length / 3), 1.2]);
  const oak = useWoodTexture(C.wood, [length / 2, 0.2], 5);
  const glow = useGlowTexture();
  return (
    <group position={position} rotation={rotation}>
      <mesh position={[0, H / 2, 0]} receiveShadow>
        <planeGeometry args={[length, H]} />
        <meshStandardMaterial map={plaster} roughness={0.95} />
      </mesh>
      <Slats length={length} />
      {/* oak rail */}
      <mesh position={[0, WAINSCOT + 0.025, 0.04]} castShadow>
        <boxGeometry args={[length, 0.05, 0.07]} />
        <meshStandardMaterial map={oak} roughness={0.45} />
      </mesh>
      {/* cove light along the top, washing down the wall */}
      <mesh position={[0, H - 0.03, 0.06]}>
        <boxGeometry args={[length, 0.02, 0.02]} />
        <meshBasicMaterial color={[1.3, 1.27, 1.2]} toneMapped={false} />
      </mesh>
      <mesh position={[0, H - 0.6, 0.01]}>
        <planeGeometry args={[length, 1.2]} />
        <meshBasicMaterial map={glow} color="#fff1dc" transparent opacity={0.1} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  );
}

/** Long recessed slot lights in the ceiling. */
function CeilingLights() {
  return (
    <>
      {[-2.3, 0, 2.3].map((x) => (
        <group key={x} position={[x, ROOM.H - 0.005, -1.8]}>
          <mesh rotation-x={Math.PI / 2}>
            <planeGeometry args={[0.24, 5.6]} />
            <meshStandardMaterial color="#05080f" />
          </mesh>
          <mesh rotation-x={Math.PI / 2} position={[0, -0.004, 0]}>
            <planeGeometry args={[0.1, 5.4]} />
            <meshBasicMaterial color={[1.25, 1.27, 1.32]} toneMapped={false} />
          </mesh>
        </group>
      ))}
      {/* round speakers */}
      {[-3.5, 3.5].map((x) => (
        <mesh key={x} rotation-x={Math.PI / 2} position={[x, ROOM.H - 0.006, -3.6]}>
          <circleGeometry args={[0.16, 32]} />
          <meshStandardMaterial color="#d9dee8" roughness={0.6} />
        </mesh>
      ))}
    </>
  );
}

export function Room() {
  const { H, BACK, FRONT, HALF } = ROOM;
  const depth = FRONT - BACK;
  const midZ = (FRONT + BACK) / 2;
  const tl = TUNNEL.x - TUNNEL.width / 2;
  const tr = TUNNEL.x + TUNNEL.width / 2;
  const leftW = tl + HALF;
  const rightW = HALF - tr;
  const plaster = usePlasterTexture(C.wall, [0.5, 0.4]);
  // 60cm acoustic ceiling tiles
  const ceilingTiles = useCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#4a5470";
      ctx.fillRect(0, 0, w, h);
      const r = rng(5);
      for (let i = 0; i < 1500; i++) {
        ctx.fillStyle = `rgba(0,0,0,${r() * 0.12})`;
        ctx.fillRect(r() * w, r() * h, 2, 2);
      }
      ctx.strokeStyle = "#2a3046";
      ctx.lineWidth = 6;
      ctx.strokeRect(0, 0, w, h);
    },
    [(HALF * 2) / 0.6, depth / 0.6],
  );

  return (
    <group>
      <Floor />
      <Crest />

      {/* Back wall, split around the tunnel */}
      <Wall length={leftW} position={[-HALF + leftW / 2, 0, BACK]} />
      <Wall length={rightW} position={[HALF - rightW / 2, 0, BACK]} />
      <mesh position={[TUNNEL.x, TUNNEL.height + (H - TUNNEL.height) / 2, BACK]}>
        <planeGeometry args={[TUNNEL.width, H - TUNNEL.height]} />
        <meshStandardMaterial map={plaster} roughness={0.95} />
      </mesh>
      {/* Side walls */}
      <Wall length={depth} position={[-HALF, 0, midZ]} rotation={[0, Math.PI / 2, 0]} />
      <Wall length={depth} position={[HALF, 0, midZ]} rotation={[0, -Math.PI / 2, 0]} />
      {/* Ceiling */}
      <mesh rotation-x={Math.PI / 2} position={[0, H, midZ]}>
        <planeGeometry args={[HALF * 2, depth]} />
        <meshStandardMaterial map={ceilingTiles} roughness={1} />
      </mesh>
      <CeilingLights />
      <Motto />
    </group>
  );
}
