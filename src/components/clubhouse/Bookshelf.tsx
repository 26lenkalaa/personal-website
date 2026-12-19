"use client";

import { posts } from "@/content/posts";
import { C, body, display, useCanvasTexture } from "./helpers";
import { Hotspot } from "./Hotspot";

const W = 2.4;
const H = 2.3;
const D = 0.38;
const SHELF_Y = [0.06, 0.56, 1.06, 1.56, 2.06];
const BOOK_COLORS = [C.kit, "#2c4a8a", C.turf, C.gold, "#7a3b8f", C.chalk];

function PreseasonSign() {
  const tex = useCanvasTexture(512, 300, (ctx, w, h) => {
    ctx.fillStyle = C.chalk;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = C.kit;
    ctx.fillRect(0, 0, w, 56);
    ctx.fillStyle = C.chalk;
    ctx.font = `600 30px ${body()}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("NOTICE TO SUPPORTERS", w / 2, 30);
    ctx.fillStyle = "#10131c";
    ctx.font = `92px ${display()}`;
    ctx.fillText("PRE-SEASON", w / 2, 140);
    ctx.font = `500 30px ${body()}`;
    ctx.fillText("First posts are still in training.", w / 2, 230);
  });
  return (
    <mesh position={[0, 1.06 + 0.22, -D / 2 + 0.06]} rotation-x={-0.08}>
      <planeGeometry args={[0.62, 0.36]} />
      <meshStandardMaterial map={tex} roughness={0.8} />
    </mesh>
  );
}

function Bookend({ x, y }: { x: number; y: number }) {
  return (
    <group position={[x, y, 0]}>
      <mesh position={[0, 0.005, 0]}>
        <boxGeometry args={[0.14, 0.01, 0.16]} />
        <meshStandardMaterial color="#2a2f3a" metalness={0.8} roughness={0.3} />
      </mesh>
      <mesh position={[0, 0.09, 0]}>
        <boxGeometry args={[0.01, 0.18, 0.16]} />
        <meshStandardMaterial color="#2a2f3a" metalness={0.8} roughness={0.3} />
      </mesh>
    </group>
  );
}

/** Lays books out left to right, starting one shelf up, wrapping to the next shelf. */
function layoutBooks() {
  let shelf = 1;
  let x = -W / 2 + 0.12;
  return posts.map((post, i) => {
    const w = 0.05 + ((i * 37) % 4) * 0.012;
    const h = 0.28 + ((i * 53) % 5) * 0.02;
    if (x + w > W / 2 - 0.1) {
      shelf = Math.min(shelf + 1, SHELF_Y.length - 1);
      x = -W / 2 + 0.12;
    }
    const position: [number, number, number] = [x + w / 2, SHELF_Y[shelf] + h / 2 + 0.02, 0];
    x += w + 0.006;
    return { post, w, h, position, color: BOOK_COLORS[i % BOOK_COLORS.length] };
  });
}

const BOOKS = layoutBooks();

function Books() {
  const books = BOOKS;
  return (
    <>
      {books.map(({ post, w, h, position, color }) => (
        <mesh key={post.slug} position={position} castShadow>
          <boxGeometry args={[w, h, 0.22]} />
          <meshStandardMaterial color={color} roughness={0.7} />
        </mesh>
      ))}
    </>
  );
}

export function Bookshelf() {
  const empty = posts.length === 0;
  return (
    <Hotspot
      href="/blog"
      label="Bookshelf"
      sub="Blog"
      position={[-6 + D / 2 + 0.02, 0, -1.6]}
      rotation={[0, Math.PI / 2, 0]}
      labelPosition={[0, H + 0.35, 0.4]}
    >
      {/* Carcass */}
      <mesh position={[0, H / 2, -D / 2 + 0.01]} receiveShadow>
        <boxGeometry args={[W, H, 0.02]} />
        <meshStandardMaterial color={C.woodDark} roughness={0.8} />
      </mesh>
      {[-1, 1].map((s) => (
        <mesh key={s} position={[(s * W) / 2, H / 2, 0]} castShadow>
          <boxGeometry args={[0.05, H, D]} />
          <meshStandardMaterial color={C.wood} roughness={0.6} />
        </mesh>
      ))}
      {[...SHELF_Y, H - 0.02].map((y) => (
        <mesh key={y} position={[0, y, 0]} castShadow receiveShadow>
          <boxGeometry args={[W, 0.035, D]} />
          <meshStandardMaterial color={C.wood} roughness={0.6} />
        </mesh>
      ))}

      <Books />

      {empty && (
        <>
          <PreseasonSign />
          <Bookend x={-0.7} y={0.56 + 0.02} />
          <Bookend x={0.7} y={1.56 + 0.02} />
          {/* Mini ball and a plant so the empty shelves don't look abandoned */}
          <mesh position={[0.55, 0.56 + 0.1, 0]} castShadow>
            <sphereGeometry args={[0.08, 24, 16]} />
            <meshStandardMaterial color={C.chalk} roughness={0.5} />
          </mesh>
          <group position={[-0.75, 2.06 + 0.02, 0]}>
            <mesh position={[0, 0.07, 0]}>
              <cylinderGeometry args={[0.07, 0.055, 0.14, 20]} />
              <meshStandardMaterial color={C.kit} roughness={0.6} />
            </mesh>
            <mesh position={[0, 0.2, 0]}>
              <icosahedronGeometry args={[0.1, 0]} />
              <meshStandardMaterial color={C.turf} roughness={0.8} flatShading />
            </mesh>
          </group>
        </>
      )}
    </Hotspot>
  );
}
