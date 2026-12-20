"use client";

import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import type { Group } from "three";
import { posts } from "@/content/posts";
import { springOut, C, display, text, useCanvasTexture, useEased, useIsAt, useWoodTexture } from "./helpers";
import { Hotspot } from "./Hotspot";
import { Sign } from "./Sign";
import { Flask } from "./Personal";
import { MiniBall } from "./Props";

const TEXTBOOKS = ["Linear Algebra", "Probability", "Discrete Structures", "Program Design"];

function Textbook({ title, index }: { title: string; index: number }) {
  const colors = [C.navy, C.lily, "#5b6b8c", C.gold];
  const bg = colors[index % colors.length];
  const spine = useCanvasTexture(512, 64, (ctx, w, h) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = bg === C.lily || bg === C.gold ? C.navy : C.lily;
    ctx.font = text(30, 700);
    ctx.textBaseline = "middle";
    ctx.fillText(title.toUpperCase(), 24, h / 2 + 1);
  });
  const t = 0.04;
  return (
    <mesh position={[-0.45, 0.58 + 0.02 + t / 2 + index * t, 0.02]} rotation-y={index * 0.06 - 0.08} castShadow>
      <boxGeometry args={[0.3, t, 0.22]} />
      <meshStandardMaterial attach="material-0" color={bg} />
      <meshStandardMaterial attach="material-1" color={bg} />
      <meshStandardMaterial attach="material-2" color="#f2efe6" />
      <meshStandardMaterial attach="material-3" color="#f2efe6" />
      <meshStandardMaterial attach="material-4" map={spine} />
      <meshStandardMaterial attach="material-5" color={bg} />
    </mesh>
  );
}

const W = 1.8;
const H = 2.3;
const D = 0.38;
const SHELF_Y = [0.08, 0.58, 1.08, 1.58, 2.08];
const BOOK_COLORS = [C.navy, C.lily, C.navySoft, C.gold, "#5b6b8c", "#2e4a3b"];
export const SHELF_POS: [number, number, number] = [-3.95, 0, -2.4];
export const SHELF_ROT = Math.PI / 2 - 0.25;

/** Books for posts, left to right from the middle shelf up. */
function layoutBooks() {
  let shelf = 2;
  let x = -W / 2 + 0.15;
  return posts.map((post, i) => {
    const w = 0.05 + ((i * 37) % 4) * 0.012;
    const h = 0.28 + ((i * 53) % 5) * 0.02;
    if (x + w > W / 2 - 0.1) {
      shelf = Math.min(shelf + 1, SHELF_Y.length - 1);
      x = -W / 2 + 0.15;
    }
    const position: [number, number, number] = [x + w / 2, SHELF_Y[shelf] + h / 2 + 0.02, 0];
    x += w + 0.006;
    return { post, w, h, position, color: BOOK_COLORS[i % BOOK_COLORS.length] };
  });
}
const BOOKS = layoutBooks();

/** The notebook of drafts. On the Blog page it slides off the shelf and stands up facing you. */
function Notebook() {
  const t = useEased(useIsAt("/blog"), 2.6);
  const ref = useRef<Group>(null);
  const cover = useCanvasTexture(400, 520, (ctx, w, h) => {
    ctx.fillStyle = C.navy;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(255,255,255,0.08)";
    ctx.fillRect(0, 0, 26, h);
    ctx.strokeStyle = C.lily;
    ctx.lineWidth = 3;
    ctx.strokeRect(60, 70, w - 120, 120);
    ctx.fillStyle = C.lily;
    ctx.textAlign = "center";
    ctx.font = display(46);
    ctx.fillText("DRAFTS", w / 2, 145);
    ctx.font = text(24, 500);
    ctx.fillText("first posts coming soon", w / 2, h - 60);
  });
  useFrame((state) => {
    const g = ref.current;
    if (!g) return;
    const k = springOut(t.current);
    g.position.set(
      0.45 - k * 0.45,
      1.08 + 0.035 + k * 0.32 + Math.sin(state.clock.elapsedTime * 1.4) * 0.01 * k,
      k * 0.65,
    );
    g.rotation.set(-Math.PI / 2 + k * (Math.PI / 2 - 0.12), 0, -0.2 + k * 0.2);
  });
  return (
    <group ref={ref}>
      <mesh castShadow>
        <boxGeometry args={[0.3, 0.39, 0.03]} />
        <meshStandardMaterial attach="material-0" color={C.lily} />
        <meshStandardMaterial attach="material-1" color={C.lily} />
        <meshStandardMaterial attach="material-2" color={C.lily} />
        <meshStandardMaterial attach="material-3" color={C.lily} />
        <meshStandardMaterial attach="material-4" map={cover} roughness={0.6} />
        <meshStandardMaterial attach="material-5" color={C.navy} />
      </mesh>
    </group>
  );
}

function Photo() {
  const tex = useCanvasTexture(300, 220, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#1b2a63");
    g.addColorStop(0.55, "#33478f");
    g.addColorStop(0.56, C.grass);
    g.addColorStop(1, "#2a8a4f");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = "rgba(255,255,255,0.9)";
    for (const x of [40, 260]) {
      ctx.fillRect(x - 3, 20, 6, 60);
      ctx.beginPath();
      ctx.arc(x, 20, 12, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = "rgba(255,255,255,0.7)";
    ctx.lineWidth = 3;
    ctx.strokeRect(100, 150, 100, 70);
  });
  return (
    <group position={[-0.4, 1.58 + 0.16, -0.08]} rotation-x={-0.12}>
      <mesh>
        <boxGeometry args={[0.36, 0.28, 0.025]} />
        <meshStandardMaterial color={C.woodDark} />
      </mesh>
      <mesh position={[0, 0, 0.013]}>
        <planeGeometry args={[0.3, 0.22]} />
        <meshStandardMaterial map={tex} roughness={0.4} />
      </mesh>
    </group>
  );
}

function Scarf() {
  const tex = useCanvasTexture(64, 512, (ctx, w, h) => {
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = i % 2 ? C.lily : C.navy;
      ctx.fillRect(0, (i * h) / 8, w, h / 8);
    }
  });
  return (
    <group position={[0.55, 2.1, 0.1]}>
      <mesh position={[0, -0.25, 0.09]} rotation-x={0.08}>
        <planeGeometry args={[0.16, 0.5]} />
        <meshStandardMaterial map={tex} side={2} roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.005, -0.03]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[0.16, 0.25]} />
        <meshStandardMaterial map={tex} side={2} roughness={0.9} />
      </mesh>
    </group>
  );
}

export function Bookshelf() {
  const oak = useWoodTexture("#a77d55", [1, 1], 13);
  const backing = useWoodTexture("#4a3320", [1, 2], 17);
  return (
    <Hotspot href="/blog" label="Bookshelf" tag="Blog" position={SHELF_POS} rotation={[0, SHELF_ROT, 0]} labelPosition={[0, H + 0.3, 0.4]}>
      <mesh position={[0, H / 2, -D / 2 + 0.01]} receiveShadow>
        <boxGeometry args={[W, H, 0.02]} />
        <meshStandardMaterial map={backing} roughness={0.7} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * W) / 2, H / 2, 0]} castShadow>
          <boxGeometry args={[0.05, H, D]} />
          <meshStandardMaterial map={oak} roughness={0.45} />
        </mesh>
      ))}
      {[...SHELF_Y, H - 0.02].map((y) => (
        <mesh key={y} position={[0, y, 0]} castShadow receiveShadow>
          <boxGeometry args={[W, 0.035, D]} />
          <meshStandardMaterial map={oak} roughness={0.45} />
        </mesh>
      ))}

      {BOOKS.map(({ post, w, h, position, color }) => (
        <mesh key={post.slug} position={position} castShadow>
          <boxGeometry args={[w, h, 0.22]} />
          <meshStandardMaterial color={color} roughness={0.7} />
        </mesh>
      ))}

      <Sign text="BLOG" width={0.86} height={0.25} position={[0, H + 0.135, 0.06]} />
      {/* Bits and pieces so the shelf feels lived-in until the posts arrive */}
      <Notebook />
      <Photo />
      <Scarf />
      <group position={[0.45, 0.58 + 0.1, 0]}>
        <MiniBall radius={0.085} />
      </group>
      {/* textbooks for the degree, lying on their side */}
      {TEXTBOOKS.map((title, i) => (
        <Textbook key={title} title={title} index={i} />
      ))}
      <Flask position={[0.05, 0.58 + 0.02, 0.02]} />
      <group position={[-0.6, 2.1, 0]}>
        <mesh position={[0, 0.07, 0]}>
          <cylinderGeometry args={[0.07, 0.055, 0.14, 20]} />
          <meshStandardMaterial color={C.lily} roughness={0.6} />
        </mesh>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh
            key={i}
            position={[Math.cos(i * 1.3) * 0.05, 0.2 + (i % 2) * 0.05, Math.sin(i * 1.3) * 0.05]}
            rotation={[Math.cos(i) * 0.6, i, Math.sin(i) * 0.6]}
          >
            <sphereGeometry args={[0.06, 8, 6]} />
            <meshStandardMaterial color={C.grass} roughness={0.8} flatShading />
          </mesh>
        ))}
      </group>
      <mesh position={[0.15, 1.6 + 0.09, 0]}>
        <cylinderGeometry args={[0.035, 0.05, 0.18, 16]} />
        <meshStandardMaterial color={C.gold} metalness={1} roughness={0.3} />
      </mesh>
      {[-0.06, 0.06].map((x) => (
        <RoundedBox key={x} args={[0.09, 0.08, 0.26]} radius={0.03} position={[0.55 + x, 0.08 + 0.06, 0]}>
          <meshStandardMaterial color="#0b0f1a" roughness={0.4} />
        </RoundedBox>
      ))}
    </Hotspot>
  );
}
