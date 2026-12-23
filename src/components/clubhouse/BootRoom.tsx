"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, BufferGeometry, CanvasTexture, Color, DoubleSide, Float32BufferAttribute, LinearFilter, MeshBasicMaterial, MeshStandardMaterial, MultiplyBlending, NoColorSpace, SRGBColorSpace, Vector3, type Group } from "three";
import { posts, type Post } from "@/content/posts";
import { postDate } from "@/lib/postFormat";
import { springOut, C, rng, useCanvasTexture, useEased, useIsAt } from "./helpers";
import { surfaceMaterial, useSurface, type Surface } from "./surfaces";
import { Hotspot } from "./Hotspot";
import { Sign } from "./Sign";
import { BootSet, COLOURWAYS, type BootStyle, type PlacedBoot } from "./Boot";
import { crispMaps, preloadModel, useModel } from "./useModel";
import { Optional } from "./Optional";
import { MiniBall } from "./Props";

/**
 * The Blog spot: a boot-room wall. Walnut boot cubbies below (modelled in
 * Blender, public/models/bootroom.glb), a pair of boots standing in each, and
 * a framed cork board above, where
 * each post is a pinned newspaper clipping, alongside a stat sheet, a ticket
 * stub and a note. Same footprint and place as the bookshelf it replaced.
 */

const W = 1.8;
const H = 2.3;
// Clear of the wall slats behind it.
export const BOOTROOM_POS: [number, number, number] = [-4.3, 0, -2.2];
export const BOOTROOM_ROT = Math.PI / 2 - 0.25;
// the crown board's front edge (from the model)
const CROWN_FRONT = -0.07;
// the cork board's face (from the model)
const BOARD = { x: 0, y: 1.655, z: -0.19, w: 1.54, h: 0.97 };
const PIN_Z = BOARD.z + 0.004;

/** A page font from the site's CSS variables, for drawing on canvases. */
function pageFont(variable: string, weight: number, size: number, fallback = "Georgia, serif") {
  const v = getComputedStyle(document.documentElement).getPropertyValue(variable).trim();
  return `${weight} ${size}px ${v || fallback}`;
}

/** Wraps text into lines that fit `width`, at most `max` lines; the last one ends in an ellipsis if cut. */
function wrap(ctx: CanvasRenderingContext2D, text: string, width: number, max: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > width && line) {
      lines.push(line);
      line = word;
      if (lines.length === max) break;
    } else line = next;
  }
  if (lines.length < max && line) lines.push(line);
  if (lines.length === max && words.join(" ") !== lines.join(" ")) lines[max - 1] = lines[max - 1].replace(/\s*\S*$/, " …");
  return lines;
}

/** Newsprint: warm off-white with a faint mottle, so it reads as paper. */
function newsprint(ctx: CanvasRenderingContext2D, w: number, h: number, seed: number, base = "#ebe5d4") {
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, w, h);
  const r = rng(seed);
  for (let i = 0; i < 1400; i++) {
    ctx.fillStyle = r() < 0.5 ? "rgba(90,70,40,0.05)" : "rgba(255,255,255,0.06)";
    ctx.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
  }
  // slight yellowing towards the edges
  const g = ctx.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75);
  g.addColorStop(0, "rgba(150,110,50,0)");
  g.addColorStop(1, "rgba(150,110,50,0.14)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
}

/** A post as a newspaper clipping: masthead rule, headline, dateline and the opening in two columns. */
function drawClipping(ctx: CanvasRenderingContext2D, w: number, h: number, post: Post, issue: number) {
  newsprint(ctx, w, h, 11 + issue);
  const ink = "#1b1d24";
  const m = 26;
  ctx.fillStyle = ink;
  ctx.textBaseline = "alphabetic";
  // masthead
  ctx.font = pageFont("--font-barlow", 600, 22, "sans-serif");
  ctx.letterSpacing = "6px";
  ctx.fillText("THE CLUBHOUSE", m, 44);
  ctx.textAlign = "right";
  ctx.fillText(`No. ${String(issue).padStart(2, "0")}`, w - m, 44);
  ctx.textAlign = "left";
  ctx.letterSpacing = "0px";
  ctx.fillRect(m, 56, w - 2 * m, 3);
  ctx.fillRect(m, 62, w - 2 * m, 1);
  // headline
  ctx.font = pageFont("--font-cormorant", 700, 96);
  ctx.letterSpacing = "1px";
  const head = wrap(ctx, post.title, w - 2 * m, 2);
  head.forEach((l, i) => ctx.fillText(l, m, 156 + i * 88));
  ctx.letterSpacing = "0px";
  let y = 156 + (head.length - 1) * 88 + 44;
  ctx.font = pageFont("--font-barlow", 500, 22, "sans-serif");
  ctx.fillStyle = "rgba(27,29,36,0.7)";
  ctx.fillText(`By Abhinav Lenkala · ${postDate(post.date)}`, m, y);
  y += 16;
  ctx.fillStyle = ink;
  ctx.fillRect(m, y, w - 2 * m, 1);
  // the opening, in two justified-looking columns
  ctx.font = pageFont("--font-cormorant", 500, 21);
  const colW = (w - 2 * m - 22) / 2;
  const lineH = 25;
  const rows = Math.floor((h - y - 40) / lineH);
  const lines = wrap(ctx, post.body.join(" "), colW, rows * 2);
  lines.forEach((l, i) => {
    const col = i < rows ? 0 : 1;
    ctx.fillText(l, m + col * (colW + 22), y + 34 + (i % rows) * lineH);
  });
}

/** A paper texture with a torn, slightly uneven outline (drawn as alpha). */
function useTornPaper(w: number, h: number, seed: number, draw: (ctx: CanvasRenderingContext2D, w: number, h: number) => void) {
  return useCanvasTexture(w, h, (ctx, cw, ch) => {
    draw(ctx, cw, ch);
    // tear the edges: cut away a jagged margin
    const r = rng(seed);
    ctx.globalCompositeOperation = "destination-in";
    ctx.beginPath();
    const j = () => 3 + r() * 6;
    ctx.moveTo(j(), j());
    for (let x = 0; x <= cw; x += 14) ctx.lineTo(x, j());
    for (let y = 0; y <= ch; y += 14) ctx.lineTo(cw - j(), y);
    for (let x = cw; x >= 0; x -= 14) ctx.lineTo(x, ch - j());
    for (let y = ch; y >= 0; y -= 14) ctx.lineTo(j(), y);
    ctx.closePath();
    ctx.fillStyle = "#000";
    ctx.fill();
    ctx.globalCompositeOperation = "source-over";
  });
}

/** A pushpin: a short steel needle under a coloured head. */
function Pin({ color = C.navy, position }: { color?: string; position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0, 0.008]} rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.009, 0.011, 0.012, 16]} />
        <meshStandardMaterial color={color} roughness={0.35} />
      </mesh>
      <mesh position={[0, 0, 0.016]}>
        <sphereGeometry args={[0.009, 16, 12]} />
        <meshStandardMaterial color={color} roughness={0.3} />
      </mesh>
    </group>
  );
}

/** A flat sheet pinned to the board, with a soft shadow just under it. */
function Sheet({
  map,
  size,
  position,
  tilt = 0,
  pin = C.navy,
}: {
  map: CanvasTexture;
  size: [number, number];
  position: [number, number];
  tilt?: number;
  pin?: string;
}) {
  return (
    <group position={[position[0], position[1], PIN_Z]} rotation-z={tilt}>
      <mesh position={[0.006, -0.008, -0.001]}>
        <planeGeometry args={[size[0], size[1]]} />
        <meshBasicMaterial color="#000" transparent opacity={0.18} depthWrite={false} />
      </mesh>
      <mesh>
        <planeGeometry args={size} />
        <meshStandardMaterial map={map} roughness={0.95} transparent alphaTest={0.5} />
      </mesh>
      {/* pinned through the top-left corner, clear of the lettering */}
      <Pin color={pin} position={[-size[0] / 2 + 0.022, size[1] / 2 - 0.02, 0]} />
    </group>
  );
}

let haloTexture: CanvasTexture | null = null;
function getHalo() {
  if (!haloTexture) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d")!;
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(255,255,255,0.9)");
    g.addColorStop(0.5, "rgba(255,255,255,0.35)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    haloTexture = new CanvasTexture(c);
    haloTexture.colorSpace = SRGBColorSpace;
  }
  return haloTexture;
}

/** A gold tag pinned over the newest clipping. */
function LatestTag() {
  const map = useCanvasTexture(320, 84, (ctx, w, h) => {
    ctx.fillStyle = C.navy;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = C.gold;
    ctx.fillRect(6, 6, w - 12, 3);
    ctx.fillRect(6, h - 9, w - 12, 3);
    ctx.font = pageFont("--font-barlow", 700, 38, "sans-serif");
    ctx.letterSpacing = "7px";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText("LATEST POST", w / 2 + 3, h / 2 + 2);
  });
  return (
    <group position={[-0.1, CLIP.h / 2 + 0.01, 0.004]} rotation-z={0.06}>
      <mesh>
        <planeGeometry args={[0.24, 0.063]} />
        <meshStandardMaterial map={map} roughness={0.6} />
      </mesh>
      <Pin color={C.gold} position={[-0.107, 0.018, 0]} />
    </group>
  );
}

// Where the posts' clippings go, left to right, newest first.
const CLIP = { w: 0.5, h: 0.65 };
const CLIP_SLOTS: [number, number, number][] = [
  [-0.4, 1.62, -0.02],
  [-0.05, 1.62, 0.025],
  [0.36, 1.68, -0.015],
];

/** A post's clipping: click it to read the post. On the post's page it lifts off the board towards you. */
function Clipping({ post, index }: { post: Post; index: number }) {
  const href = `/blog/${post.slug}`;
  const t = useEased(useIsAt(href), 3);
  const ref = useRef<Group>(null);
  const issue = posts.length - index;
  const map = useTornPaper(500, 650, 3 + index, (ctx, w, h) => drawClipping(ctx, w, h, post, issue));
  const [x, y, tilt] = CLIP_SLOTS[index] ?? [-0.47 + index * 0.06, 1.6 - index * 0.04, 0];
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const k = springOut(t.current);
    g.position.z = k * 0.18;
    g.rotation.z = tilt * (1 - k);
    g.rotation.y = k * 0.12;
  });
  return (
    <Hotspot href={href} label={post.title} position={[BOARD.x + x, y, PIN_Z]} labelPosition={[0, CLIP.h / 2 + 0.16, 0.12]}>
      {/* a warm pool of light on the cork around it, so the posts are the first thing you see */}
      <mesh position={[0, 0, -0.002]}>
        <planeGeometry args={[CLIP.w * 1.9, CLIP.h * 1.6]} />
        <meshBasicMaterial map={getHalo()} color="#ffcf8a" transparent opacity={0.5} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
      <group ref={ref} rotation-z={tilt}>
        <mesh position={[0.008, -0.01, -0.001]}>
          <planeGeometry args={[CLIP.w, CLIP.h]} />
          <meshBasicMaterial color="#000" transparent opacity={0.2} depthWrite={false} />
        </mesh>
        {index === 0 && <LatestTag />}
        <mesh>
          <planeGeometry args={[CLIP.w, CLIP.h]} />
          <meshStandardMaterial map={map} roughness={0.95} transparent alphaTest={0.5} onBeforeCompile={undefined} />
        </mesh>
        <Pin color={C.gold} position={[0.03, CLIP.h / 2 - 0.022, 0]} />
        {/* invisible, generous click target */}
        <mesh position={[0, 0, 0.01]}>
          <boxGeometry args={[CLIP.w + 0.04, CLIP.h + 0.04, 0.04]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      </group>
    </Hotspot>
  );
}

/** The writing so far, as a matchday stat sheet. Every number is counted from the posts themselves. */
/** How many posts before the "match stats" sheet goes up on the board. */
const STATS_FROM = 3;

function StatSheet() {
  const words = posts.reduce((n, p) => n + p.body.join(" ").split(/\s+/).length, 0);
  const latest = posts[0];
  const map = useTornPaper(400, 460, 41, (ctx, w, h) => {
    newsprint(ctx, w, h, 5, "#f2efe6");
    const m = 30;
    ctx.fillStyle = C.navy;
    ctx.fillRect(0, 0, w, 78);
    ctx.fillStyle = C.lily;
    ctx.font = pageFont("--font-barlow", 700, 34, "sans-serif");
    ctx.letterSpacing = "7px";
    ctx.fillText("MATCH STATS", m, 52);
    const rows: [string, string][] = [
      ["Posts", String(posts.length)],
      ["Words", words.toLocaleString("en-US")],
      ["Latest", latest ? latest.title : "-"],
      ["Written with AI", "0"],
    ];
    rows.forEach(([k, v], i) => {
      const y = 150 + i * 82;
      ctx.fillStyle = "rgba(19,34,87,0.62)";
      ctx.font = pageFont("--font-barlow", 600, 24, "sans-serif");
      ctx.letterSpacing = "3px";
      ctx.fillText(k.toUpperCase(), m, y);
      ctx.fillStyle = C.navy;
      ctx.font = pageFont("--font-barlow", 800, 44, "sans-serif");
      ctx.letterSpacing = "1px";
      ctx.textAlign = "right";
      ctx.fillText(v, w - m, y + 4, w - 2 * m - 170);
      ctx.textAlign = "left";
      ctx.fillStyle = "rgba(19,34,87,0.15)";
      ctx.fillRect(m, y + 26, w - 2 * m, 2);
    });
  });
  return <Sheet map={map} size={[0.34, 0.391]} position={[0.37, 1.83]} tilt={0.03} />;
}

/** A team polaroid: the squad lined up on a floodlit pitch, as a small instant print. */
function Polaroid() {
  const map = useCanvasTexture(300, 360, (ctx, w, h) => {
    ctx.fillStyle = "#f7f5ef";
    ctx.fillRect(0, 0, w, h);
    // the photo: floodlit pitch at dusk, a row of players in navy and white
    const px = 18, py = 18, pw = w - 36, ph = 250;
    const sky = ctx.createLinearGradient(0, py, 0, py + ph);
    sky.addColorStop(0, "#1a2a5c");
    sky.addColorStop(0.45, "#5c6f9e");
    sky.addColorStop(0.46, "#2f7a49");
    sky.addColorStop(1, "#235f39");
    ctx.fillStyle = sky;
    ctx.fillRect(px, py, pw, ph);
    const r = rng(8);
    for (let i = 0; i < 9; i++) {
      const x = px + 22 + i * ((pw - 44) / 8);
      const y = py + ph * 0.5 + (i % 2) * 10;
      ctx.fillStyle = i % 3 === 1 ? "#132257" : "#f2f3f5";
      ctx.fillRect(x - 9, y, 18, 34);
      ctx.fillStyle = "#e0b48f";
      ctx.beginPath();
      ctx.arc(x, y - 8, 8 + r(), 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#16224a";
      ctx.fillRect(x - 8, y + 34, 7, 22);
      ctx.fillRect(x + 1, y + 34, 7, 22);
    }
    // floodlight bloom and a soft instant-film fade
    const g = ctx.createRadialGradient(px + pw * 0.8, py + 20, 0, px + pw * 0.8, py + 20, 120);
    g.addColorStop(0, "rgba(255,245,220,0.7)");
    g.addColorStop(1, "rgba(255,245,220,0)");
    ctx.fillStyle = g;
    ctx.fillRect(px, py, pw, ph);
    ctx.fillStyle = "rgba(255,230,190,0.12)";
    ctx.fillRect(px, py, pw, ph);
    ctx.fillStyle = "#1d3aa0";
    ctx.font = pageFont("--font-barlow", 600, 30, "cursive");
    ctx.fillText("the lads, 2026", 30, h - 36);
  });
  return <Sheet map={map} size={[0.19, 0.228]} position={[0.03, 1.9]} tilt={-0.07} pin={C.gold} />;
}

/** A handwritten index card: more to come. */
function Note() {
  const map = useCanvasTexture(300, 200, (ctx, w, h) => {
    ctx.fillStyle = "#fbf8ef";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(127,178,255,0.45)";
    ctx.lineWidth = 2;
    for (let y = 70; y < h; y += 34) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w, y);
      ctx.stroke();
    }
    ctx.fillStyle = "#1d3aa0";
    ctx.font = pageFont("--font-barlow", 600, 30, "cursive");
    ctx.fillText("More posts", 22, 62);
    ctx.fillText("coming soon", 22, 98);
    ctx.font = pageFont("--font-barlow", 600, 22, "cursive");
    ctx.fillText("- A.L.", 180, 150);
  });
  return <Sheet map={map} size={[0.24, 0.16]} position={[0.06, 1.3]} tilt={0.06} pin="#7fb2ff" />;
}

// Eight cubbies, a pair of boots in each, every pair different (as left by
// different players): left to right, the bottom row then the top. Some came
// in muddy, some were cleaned.
const CUBBY_X = [-0.6469, -0.2156, 0.2156, 0.6469];
const CUBBY_FLOOR = [0.105, 0.545];
type Stance = "neat" | "splayed" | "staggered" | "apart";
const PAIRS: { style: BootStyle; stance: Stance }[] = [
  { style: { ...COLOURWAYS.tanLeather, kind: "classic", pose: "neat", mud: true }, stance: "neat" },
  { style: { ...COLOURWAYS.chromeStrike, kind: "speed", pose: "angled" }, stance: "splayed" },
  { style: { ...COLOURWAYS.midnightShard, kind: "control", pose: "neat", mud: true }, stance: "staggered" },
  { style: { ...COLOURWAYS.iceSplit, kind: "speed", pose: "apart" }, stance: "apart" },
  { style: { ...COLOURWAYS.sunsetAmber, kind: "speed", pose: "angled" }, stance: "splayed" },
  { style: { ...COLOURWAYS.ultraviolet, kind: "speed", pose: "neat" }, stance: "staggered" },
  { style: { ...COLOURWAYS.tealStorm, kind: "control", pose: "apart", mud: true }, stance: "apart" },
  { style: { ...COLOURWAYS.marbleWhite, kind: "classic", pose: "neat" }, stance: "neat" },
];
// How a pair was set down: [x, z, turn] for the left boot, then the right
// (a positive turn swings the toe to the right). Never quite square: toes
// splay a little, one boot sits back. Spaced so heels and toes stay apart.
const STANCES: Record<Stance, [number, number, number][]> = {
  neat: [
    [-0.056, 0.004, -0.04],
    [0.058, -0.008, 0.05],
  ],
  splayed: [
    [-0.08, 0, -0.22],
    [0.08, -0.016, 0.16],
  ],
  staggered: [
    [-0.06, -0.035, 0.03],
    [0.062, 0.02, -0.07],
  ],
  apart: [
    [-0.09, 0.012, -0.3],
    [0.088, -0.02, 0.24],
  ],
};
// the pairs stand a touch back of the cubby's middle
const PAIR_Z = -0.02;

/** Every boot in the cubbies, standing on its cubby floor. */
const CUBBY_BOOTS: PlacedBoot[] = PAIRS.flatMap(({ style, stance }, i) =>
  STANCES[stance].map(([dx, dz, turn]) => ({
    style,
    at: [CUBBY_X[i % 4] + dx, CUBBY_FLOOR[i < 4 ? 0 : 1], PAIR_Z + dz] as [number, number, number],
    turn,
  })),
);

let shadeAtlas: CanvasTexture | null = null;
// The shade atlas: three 128 px squares side by side, 8 px apart. Each is read
// 2 px in from its edges, so no square bleeds into the next.
const ATLAS_W = 400;
const SQUARE = (k: number) => {
  const x = k * 136;
  return { u0: (x + 2) / ATLAS_W, u1: (x + 126) / ATLAS_W, v0: 2 / 128, v1: 126 / 128 };
};
/**
 * The shade inside each cubby, as light baked into a box would fall: the back
 * darkens into its corners and under the shelf above (square 0), the floor
 * darkens towards the back (square 1), and every boot sits in a soft contact
 * shadow (square 2). Multiplied over the live light, so the boots sit in the
 * unit rather than in front of it.
 */
function getShadeAtlas() {
  if (!shadeAtlas) {
    const c = document.createElement("canvas");
    c.width = ATLAS_W;
    c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, ATLAS_W, 128);
    // the back
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, 128, 128);
    ctx.clip();
    ctx.fillStyle = "#8a8a8a";
    ctx.fillRect(0, 0, 128, 128);
    // lighter towards the open bottom middle, where the room's light reaches in
    const g = ctx.createRadialGradient(64, 104, 0, 64, 104, 90);
    g.addColorStop(0, "rgba(255,255,255,0.75)");
    g.addColorStop(1, "rgba(255,255,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    // and darkest right under the shelf above and into the side corners
    const top = ctx.createLinearGradient(0, 0, 0, 40);
    top.addColorStop(0, "rgba(0,0,0,0.45)");
    top.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, 128, 40);
    for (const [x0, x1] of [[0, 18], [128, 110]]) {
      const side = ctx.createLinearGradient(x0, 0, x1, 0);
      side.addColorStop(0, "rgba(0,0,0,0.35)");
      side.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = side;
      ctx.fillRect(Math.min(x0, x1), 0, 18, 128);
    }
    ctx.restore();
    // the floor: v runs from the back (top of the square) to the front
    const f = ctx.createLinearGradient(0, 0, 0, 128);
    f.addColorStop(0, "#7a7a7a");
    f.addColorStop(0.7, "#e4e4e4");
    f.addColorStop(1, "#ffffff");
    ctx.fillStyle = f;
    ctx.fillRect(136, 0, 128, 128);
    // a boot's contact shadow: darkest under the sole, a soft falloff around it
    ctx.save();
    ctx.translate(272 + 64, 64);
    const blob = ctx.createRadialGradient(0, 0, 0, 0, 0, 62);
    blob.addColorStop(0, "rgb(40,40,40)");
    blob.addColorStop(0.55, "rgb(64,64,64)");
    blob.addColorStop(0.7, "rgb(125,125,125)");
    blob.addColorStop(0.85, "rgb(205,205,205)");
    blob.addColorStop(1, "rgb(255,255,255)");
    ctx.fillStyle = blob;
    ctx.fillRect(-64, -64, 128, 128);
    ctx.restore();
    shadeAtlas = new CanvasTexture(c);
    // the grey levels are the shade factors themselves, not sRGB colours
    shadeAtlas.colorSpace = NoColorSpace;
    shadeAtlas.generateMipmaps = false;
    shadeAtlas.minFilter = LinearFilter;
  }
  return shadeAtlas;
}

/**
 * All the cubbies' shade and the boots' contact shadows as one mesh (one draw
 * instead of one per plane): each is a quad given as its centre, its two half
 * axes, and the atlas square it shows.
 */
function useShadeGeometry() {
  return useMemo(() => {
    const quads: { c: Vector3; u: Vector3; v: Vector3; k: number }[] = [];
    for (const y of CUBBY_FLOOR)
      for (const x of CUBBY_X) {
        // the back panel, and the floor (its texture's top edge at the back)
        quads.push({ c: new Vector3(x, y + 0.205, -0.199), u: new Vector3(0.205, 0, 0), v: new Vector3(0, 0.205, 0), k: 0 });
        quads.push({ c: new Vector3(x, y + 0.001, -0.02), u: new Vector3(0.205, 0, 0), v: new Vector3(0, 0, -0.18), k: 1 });
      }
    // under each boot, along its length, falling a little behind it (the light is in front)
    for (const b of CUBBY_BOOTS) {
      const along = new Vector3(Math.sin(b.turn), 0, Math.cos(b.turn));
      // (across x along points up, so the quad faces up)
      const across = new Vector3(-along.z, 0, along.x);
      const c = new Vector3(...b.at).addScaledVector(along, -0.008);
      c.y += 0.0015;
      c.z -= 0.01;
      quads.push({ c, u: across.multiplyScalar(0.085), v: along.multiplyScalar(0.185), k: 2 });
    }
    const pos: number[] = [];
    const uv: number[] = [];
    const index: number[] = [];
    quads.forEach(({ c, u, v, k }, i) => {
      const { u0, u1, v0, v1 } = SQUARE(k);
      for (const [su, sv] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        pos.push(c.x + su * u.x + sv * v.x, c.y + su * u.y + sv * v.y, c.z + su * u.z + sv * v.z);
        uv.push(su < 0 ? u0 : u1, sv < 0 ? v0 : v1);
      }
      index.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    });
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(pos, 3));
    g.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    g.setIndex(index);
    g.computeBoundingSphere();
    return g;
  }, []);
}

function CubbyShade() {
  const geometry = useShadeGeometry();
  return (
    <mesh geometry={geometry} raycast={() => null}>
      <meshBasicMaterial map={getShadeAtlas()} transparent premultipliedAlpha blending={MultiplyBlending} depthWrite={false} toneMapped={false} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

let washTexture: CanvasTexture | null = null;
/** The picture light's wash: brightest under the bar, falling off down the board. */
function getWash() {
  if (!washTexture) {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    const g = ctx.createLinearGradient(0, 0, 0, 256);
    for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, `rgba(255,255,255,${(1 - i / 8) ** 1.6})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 256);
    washTexture = new CanvasTexture(c);
    washTexture.colorSpace = SRGBColorSpace;
  }
  return washTexture;
}

/** Rolls of athletic tape: a white one and a navy one, on their sides and stood up. */
function Tape({ position, color, lying = false }: { position: [number, number, number]; color: string; lying?: boolean }) {
  return (
    <group position={position} rotation={lying ? [Math.PI / 2, 0, 0.4] : [0, 0, 0]}>
      <mesh position={[0, lying ? 0 : 0.019, 0]} castShadow>
        <cylinderGeometry args={[0.038, 0.038, 0.038, 28, 1, true]} />
        <meshStandardMaterial color={color} roughness={0.7} side={DoubleSide} />
      </mesh>
      {/* the cardboard core */}
      <mesh position={[0, lying ? 0 : 0.019, 0]}>
        <cylinderGeometry args={[0.022, 0.022, 0.037, 20, 1, true]} />
        <meshStandardMaterial color="#c9b08a" roughness={0.9} side={DoubleSide} />
      </mesh>
      {[-1, 1].map((sgn) => (
        <mesh key={sgn} position={[0, (lying ? 0 : 0.019) + sgn * 0.019, 0]} rotation-x={-Math.PI / 2 * sgn}>
          <ringGeometry args={[0.022, 0.038, 28]} />
          <meshStandardMaterial color={color} roughness={0.8} side={DoubleSide} />
        </mesh>
      ))}
    </group>
  );
}

/** A stiff boot brush: walnut back, dark bristles. */
function Brush({ position, ry = 0 }: { position: [number, number, number]; ry?: number }) {
  return (
    <group position={position} rotation-y={ry}>
      <mesh position={[0, 0.03, 0]} castShadow>
        <boxGeometry args={[0.17, 0.022, 0.06]} />
        <meshStandardMaterial color="#5a3b22" roughness={0.5} />
      </mesh>
      <mesh position={[0, 0.012, 0]}>
        <boxGeometry args={[0.16, 0.024, 0.052]} />
        <meshStandardMaterial color="#1d1a17" roughness={1} />
      </mesh>
    </group>
  );
}

/** The kit on the worktop, so it reads as a working boot room. */
function KitDetail() {
  return (
    <>
      {/* on the worktop */}
      <group position={[0.18, 1.03 + 0.11, 0.03]}>
        <MiniBall radius={0.11} />
      </group>
      <Tape position={[-0.32, 1.03, 0.06]} color="#f3f1ec" />
      <Tape position={[-0.24, 1.03 + 0.038, 0.05]} color={C.navy} lying />
      <Brush position={[-0.58, 1.03, 0.04]} ry={0.35} />
    </>
  );
}

/** The unit itself, modelled in Blender. */
function UnitModel({ walnut }: { walnut: Surface }) {
  const cork = useCanvasTexture(512, 512, (ctx, w, h) => {
    ctx.fillStyle = "#a5784f";
    ctx.fillRect(0, 0, w, h);
    const r = rng(19);
    // cork granules: lighter and darker flecks in roughly equal measure
    for (let i = 0; i < 9000; i++) {
      const v = r();
      ctx.fillStyle = v < 0.45 ? `rgba(70,40,20,${0.15 + r() * 0.25})` : v < 0.9 ? `rgba(220,180,130,${0.12 + r() * 0.2})` : "rgba(40,22,10,0.35)";
      const s = 1 + r() * 3.5;
      ctx.fillRect(r() * w, r() * h, s, s * (0.6 + r() * 0.8));
    }
  }, [3, 2]);
  const object = useModel("bootroom.glb", (mesh, mat) => {
    mesh.receiveShadow = true;
    if (mat.name === "Walnut") return surfaceMaterial(walnut, { color: "#6e4c31", roughness: 0.45, varnish: 0.4 });
    if (mat.name === "BackPanel") return surfaceMaterial(walnut, { color: "#3b2819", roughness: 0.7 });
    if (mat.name === "WalnutEndGrain") return surfaceMaterial(walnut, { color: "#3e2a1c", roughness: 0.6 });
    if (mat.name === "Cork") return crispMaps(new MeshStandardMaterial({ map: cork, roughness: 0.95, color: "#ffffff" }));
    if (mat.name === "LED") return new MeshBasicMaterial({ color: new Color(1.2, 1.08, 0.9), toneMapped: false });
  }, { merge: true });
  return <primitive object={object} />;
}
preloadModel("bootroom.glb");


export function BootRoom() {
  // the model's UVs are in metres with the grain along u, matching the veneer scan's 1 m tile
  const walnut = useSurface("walnut", [1, 1], 0.6);
  // newest post first
  const ordered = useMemo(() => [...posts].sort((a, b) => b.date.localeCompare(a.date)), []);
  return (
    <Hotspot href="/blog" label="the boot room" position={BOOTROOM_POS} rotation={[0, BOOTROOM_ROT, 0]} labelPosition={[0, H + 0.5, 0]}>
      <Optional>
        <UnitModel walnut={walnut} />
      </Optional>
      {/* the picture light washing down the board */}
      <mesh position={[BOARD.x, BOARD.y + 0.1, BOARD.z + 0.002]}>
        <planeGeometry args={[BOARD.w, BOARD.h * 0.9]} />
        <meshBasicMaterial map={getWash()} color="#ffd9a6" transparent opacity={0.22} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
      {/* Square to the unit, standing on its crown board (H, 14 cm deep from
          z -0.21 to -0.07), a couple of centimetres back from its front edge.
          It used to stand 7 cm in front of the crown, a centimetre up, with
          nothing under it: from the room it hovered over the unit. */}
      <Sign text="BLOG" width={0.98} height={0.245} position={[0, H + 0.001 + 0.1225, CROWN_FRONT - 0.03]} />

      {ordered.map((post, i) => (
        <Clipping key={post.slug} post={post} index={i} />
      ))}
      {/* the stats only say something once there are a few posts to count */}
      {posts.length >= STATS_FROM && <StatSheet />}
      <Note />
      <Polaroid />

      <CubbyShade />
      {/* every boot in the cubbies, drawn together */}
      <BootSet boots={CUBBY_BOOTS} />
      <KitDetail />

    </Hotspot>
  );
}

export { W as BOOTROOM_W };
