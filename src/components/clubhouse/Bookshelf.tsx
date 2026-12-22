"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { MeshStandardMaterial, type Group, type Texture } from "three";
import { posts } from "@/content/posts";
import { springOut, C, display, text, useCanvasTexture, useEased, useIsAt } from "./helpers";
import { surfaceMaterial, useSurface, type Surface } from "./surfaces";
import { Hotspot } from "./Hotspot";
import { Sign } from "./Sign";
import { Flask } from "./Personal";
import { crispMaps, preloadModel, useModel } from "./useModel";
import { Optional } from "./Optional";

// The four textbooks in textbooks.glb, bottom to top, and their cloth colours.
const TEXTBOOKS = ["Linear Algebra", "Probability", "Discrete Structures", "Program Design"];
const TEXTBOOK_COLORS = [C.navy, C.lily, "#5b6b8c", C.gold];

/** A textbook's spine: its title on the cloth colour. */
function useSpineTexture(index: number) {
  return useCanvasTexture(512, 64, (ctx, w, h) => {
    const bg = TEXTBOOK_COLORS[index];
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = bg === C.lily || bg === C.gold ? C.navy : C.lily;
    ctx.font = text(30, 700);
    ctx.textBaseline = "middle";
    ctx.fillText(TEXTBOOKS[index].toUpperCase(), 24, h / 2 + 1);
  });
}

/**
 * Textbooks for the degree, lying in a stack, modelled in Blender: rounded
 * spines, boards and page blocks. Each title is painted on its spine.
 */
function TextbooksModel() {
  const spines = [useSpineTexture(0), useSpineTexture(1), useSpineTexture(2), useSpineTexture(3)];
  const object = useModel("textbooks.glb", (mesh, mat) => {
    const spine = /^Spine(\d)$/.exec(mat.name);
    if (!spine) return;
    const map = spines[Number(spine[1])].clone();
    map.flipY = false; // glTF UVs
    map.needsUpdate = true;
    return crispMaps(new MeshStandardMaterial({ map, color: "#ffffff", roughness: mat.roughness }));
  }, { merge: true });
  // the stack's base centre, on the second shelf
  return <primitive object={object} position={[-0.45, 0.6, 0.02]} />;
}
preloadModel("textbooks.glb");

const W = 1.8;
const H = 2.3;
// shelf centres; their tops (where things rest) are 2 cm higher
const SHELF_Y = [0.08, 0.58, 1.08, 1.58, 2.08];
const BOOK_COLORS = [C.navy, C.lily, C.navySoft, C.gold, "#5b6b8c", "#2e4a3b"];
// Clear of the wall slats behind it (closer and its corner cut into them).
export const SHELF_POS: [number, number, number] = [-4.3, 0, -2.2];
export const SHELF_ROT = Math.PI / 2 - 0.25;

type Spine = {
  w: number;
  h: number;
  color: string;
  /** Paints the spine, in nominal units of SPINE_W x SPINE_H. */
  draw?: (ctx: CanvasRenderingContext2D, w: number, h: number) => void;
};
const SPINE_W = 176;
const SPINE_H = 800;
const REED_BLUE = "#1c4ea3";

/**
 * "Thinking Reed" is dressed like a manga volume's spine, after Ao Ashi, the
 * series the post starts from: blue cloth (ao is blue), a gold reed (ashi can
 * also be read as reed, the reed in "a thinking reed"), a volume number at the
 * head and the author at the foot. All of it is drawn here; nothing is taken
 * from the series itself.
 */
function drawThinkingReedSpine(ctx: CanvasRenderingContext2D, w: number, h: number) {
  // cloth over a rounded spine: darker at the edges, lighter down the middle
  const round = ctx.createLinearGradient(0, 0, w, 0);
  round.addColorStop(0, "#123a80");
  round.addColorStop(0.5, "#2a62c0");
  round.addColorStop(1, "#123a80");
  ctx.fillStyle = round;
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "rgba(255,255,255,0.045)";
  for (let y = 0; y < h; y += 3) ctx.fillRect(0, y, w, 1);
  ctx.fillStyle = "rgba(0,0,0,0.05)";
  for (let x = 0; x < w; x += 4) ctx.fillRect(x, 0, 1, h);

  // gold rules at the head and foot
  ctx.fillStyle = C.gold;
  for (const [y, t] of [[16, 3], [24, 1.5], [h - 25.5, 1.5], [h - 19, 3]] as const) ctx.fillRect(12, y, w - 24, t);

  // volume number in a white box, like a manga spine
  ctx.fillStyle = C.lily;
  ctx.beginPath();
  ctx.roundRect(36, 42, w - 72, 92, 8);
  ctx.fill();
  ctx.fillStyle = REED_BLUE;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = text(15, 700);
  ctx.letterSpacing = "3px";
  ctx.fillText("NO.", w / 2 + 1.5, 64);
  ctx.font = display(58);
  ctx.letterSpacing = "0px";
  ctx.fillText("01", w / 2, 122);

  // the title down the spine, in two lines; reading top to bottom, the first line is on the right
  ctx.save();
  ctx.translate(w / 2, 162);
  ctx.rotate(Math.PI / 2);
  ctx.fillStyle = C.lily;
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.letterSpacing = "5px";
  let size = 64;
  ctx.font = display(size);
  while (ctx.measureText("THINKING").width > 410 && size > 30) ctx.font = display(--size);
  ctx.fillText("THINKING", 0, -size * 0.52);
  ctx.fillStyle = C.gold;
  ctx.fillText("REED", 0, size * 0.56);
  ctx.restore();

  // a reed: two stalks, long leaves and feathery plumes, in gold
  ctx.strokeStyle = "#d9b866";
  ctx.lineCap = "round";
  const stalk = (x0: number, lean: number, top: number) => {
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(x0, h - 52);
    ctx.quadraticCurveTo(x0 + lean * 0.3, (h - 52 + top) / 2, x0 + lean, top);
    ctx.stroke();
    // plume: short strokes fanning off the tip
    ctx.lineWidth = 1.6;
    for (let i = 0; i < 9; i++) {
      const y = top + i * 5;
      const x = x0 + lean * (1 - i * 0.02);
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + (i % 2 ? 13 : -13) + lean * 0.4, y - 10);
      ctx.stroke();
    }
  };
  stalk(w / 2 - 14, 22, h - 205);
  stalk(w / 2 + 18, -12, h - 172);
  ctx.lineWidth = 2.4;
  for (const [x, y, dx, dy] of [[w / 2 - 10, h - 92, -46, -58], [w / 2 + 16, h - 82, 44, -66], [w / 2 - 6, h - 128, 40, -44]] as const) {
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + dx * 0.3, y + dy * 0.7, x + dx, y + dy);
    ctx.stroke();
  }

  // the author at the foot
  ctx.fillStyle = C.lily;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.font = text(16, 700);
  ctx.letterSpacing = "3px";
  ctx.fillText("LENKALA", w / 2 + 1.5, h - 34);
}

// Posts with a spine of their own; the rest get their title on plain cloth.
const SPINES: Record<string, Spine> = {
  "thinking-reed": { w: 0.075, h: 0.34, color: REED_BLUE, draw: drawThinkingReedSpine },
};

/** Books for posts, left to right from the middle shelf up. */
function layoutBooks() {
  let shelf = 2;
  let x = -W / 2 + 0.15;
  return posts.map((post, i) => {
    const custom = SPINES[post.slug];
    const w = custom?.w ?? 0.05 + ((i * 37) % 4) * 0.012;
    const h = custom?.h ?? 0.28 + ((i * 53) % 5) * 0.02;
    if (x + w > W / 2 - 0.1) {
      shelf = Math.min(shelf + 1, SHELF_Y.length - 1);
      x = -W / 2 + 0.15;
    }
    const position: [number, number, number] = [x + w / 2, SHELF_Y[shelf] + h / 2 + 0.02, 0];
    x += w + 0.006;
    return { post, w, h, position, color: custom?.color ?? BOOK_COLORS[i % BOOK_COLORS.length], draw: custom?.draw };
  });
}
const BOOKS = layoutBooks();

/** A post's book: click it to read the post. On the post's page it slides forward off the shelf. */
function PostBook({ book }: { book: (typeof BOOKS)[number] }) {
  const { post, w, h, position, color, draw } = book;
  const href = `/blog/${post.slug}`;
  const t = useEased(useIsAt(href), 3);
  const ref = useRef<Group>(null);
  const spine = useCanvasTexture(SPINE_W, SPINE_H, (ctx, cw, ch) => {
    if (draw) return draw(ctx, cw, ch);
    ctx.fillStyle = color;
    ctx.fillRect(0, 0, cw, ch);
    ctx.save();
    ctx.translate(cw / 2, 40);
    ctx.rotate(Math.PI / 2);
    ctx.fillStyle = color === C.lily || color === C.gold ? C.navy : C.lily;
    ctx.textBaseline = "middle";
    ctx.font = display(52);
    ctx.fillText(post.title.toUpperCase(), 0, 0, ch - 80);
    ctx.restore();
  });
  const materials = useMemo(() => {
    const cloth = new MeshStandardMaterial({ color, roughness: 0.75 });
    const pages = new MeshStandardMaterial({ color: "#efe6d2", roughness: 0.9 });
    const face = crispMaps(new MeshStandardMaterial({ map: spine, roughness: 0.7 }));
    // box faces: +x, -x, +y, -y, +z (the spine, facing the room), -z
    return [cloth, cloth, pages, pages, face, cloth];
  }, [color, spine]);
  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const k = springOut(t.current);
    g.position.z = k * 0.16;
    g.rotation.y = k * 0.18;
  });
  return (
    <Hotspot href={href} label={post.title} position={position} labelPosition={[0, h / 2 + 0.22, 0.12]}>
      <group ref={ref}>
        <mesh material={materials} castShadow>
          <boxGeometry args={[w, h, 0.22]} />
        </mesh>
        {/* invisible, more generous click target: a spine is a narrow thing to hit */}
        <mesh position={[0, 0, 0.02]}>
          <boxGeometry args={[w + 0.06, h + 0.04, 0.24]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      </group>
    </Hotspot>
  );
}

/** The notebook, modelled in Blender: boards, page block, elastic and a ribbon. The cover is painted. */
function NotebookModel({ cover }: { cover: Texture }) {
  const object = useModel("notebook.glb", (mesh) => {
    if (mesh.name !== "Cover") return;
    const map = cover.clone();
    map.flipY = false; // glTF UVs
    map.needsUpdate = true;
    // the printed cover lies exactly on the board's face: pull it forward in
    // depth so the two don't fight
    return crispMaps(
      new MeshStandardMaterial({ map, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -4 }),
    );
  }, { merge: true });
  return <primitive object={object} />;
}
preloadModel("notebook.glb");

// Lying on the shelf it's turned a little, so it sits forward of the centre to
// keep its back corner clear of the back panel.
const NOTEBOOK_REST_Z = 0.055;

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
    ctx.fillText("more posts coming soon", w / 2, h - 60);
  });
  useFrame((state) => {
    const g = ref.current;
    if (!g) return;
    const k = springOut(t.current);
    g.position.set(
      0.45 - k * 0.45,
      1.08 + 0.035 + k * 0.32 + Math.sin(state.clock.elapsedTime * 1.4) * 0.01 * k,
      NOTEBOOK_REST_Z + k * (0.65 - NOTEBOOK_REST_Z),
    );
    g.rotation.set(-Math.PI / 2 + k * (Math.PI / 2 - 0.12), 0, -0.2 + k * 0.2);
  });
  return (
    <group ref={ref}>
      <Optional>
        <NotebookModel cover={cover} />
      </Optional>
    </group>
  );
}

/** The picture frame, modelled in Blender: walnut moulding, card back and kickstand. */
function PhotoModel({ tex }: { tex: Texture }) {
  const object = useModel("photo-frame.glb", (mesh) => {
    // the glass is all but invisible anyway; skip drawing it
    if (mesh.name === "Glass") return null;
    if (mesh.name !== "Picture") return;
    const map = tex.clone();
    map.flipY = false; // glTF UVs
    map.needsUpdate = true;
    return new MeshStandardMaterial({ map, roughness: 0.4 });
  }, { merge: true });
  return <primitive object={object} />;
}
preloadModel("photo-frame.glb");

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
      <Optional>
        <PhotoModel tex={tex} />
      </Optional>
    </group>
  );
}

/** A navy-and-white bar scarf on the top shelf, draped over its front edge; modelled in Blender. */
function ScarfModel() {
  return <primitive object={useModel("scarf.glb", undefined, { merge: true })} />;
}
preloadModel("scarf.glb");

function Scarf() {
  return (
    <group position={[0.55, 2.1, 0.1]}>
      <Optional>
        <ScarfModel />
      </Optional>
    </group>
  );
}

/**
 * The bookcase itself, modelled in Blender: recessed side panels, base
 * moulding, stepped cornice, five shelves and a planked back. Its UVs are in
 * metres with the grain along u, so the wood textures repeat about every 2 m.
 */
function ShelfModel({ walnut }: { walnut: Surface }) {
  const object = useModel("bookshelf.glb", (mesh, mat) => {
    mesh.receiveShadow = true;
    if (mat.name === "Walnut") return surfaceMaterial(walnut, { color: "#6e4c31", roughness: 0.45, varnish: 0.4 });
    if (mat.name === "WalnutBack") return surfaceMaterial(walnut, { color: "#3b2819", roughness: 0.7 });
  }, { merge: true, light: "bookshelf" });
  return <primitive object={object} />;
}
preloadModel("bookshelf.glb");

export function Bookshelf() {
  // same photographic walnut as the trophy cabinet, so the room's furniture matches
  const walnut = useSurface("walnut", [0.5, 0.5], 0.6);
  return (
    <Hotspot href="/blog" label="the bookshelf" position={SHELF_POS} rotation={[0, SHELF_ROT, 0]} labelPosition={[0, H + 0.3, 0.4]}>
      <Optional>
        <ShelfModel walnut={walnut} />
      </Optional>

      {BOOKS.map((book) => (
        <PostBook key={book.post.slug} book={book} />
      ))}

      <Sign text="BLOG" width={0.86} height={0.25} position={[0, H + 0.135, 0.06]} />
      {/* a few personal things alongside the posts */}
      <Notebook />
      <Photo />
      <Scarf />
      {/* textbooks for the degree, lying on their side */}
      <Optional>
        <TextbooksModel />
      </Optional>
      <Flask position={[0.05, 0.58 + 0.02, 0.02]} />
    </Hotspot>
  );
}
