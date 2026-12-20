"use client";

import { useFrame } from "@react-three/fiber";
import { Suspense, useRef } from "react";
import { MeshStandardMaterial, type Group, type Texture } from "three";
import { posts } from "@/content/posts";
import { springOut, C, display, text, useCanvasTexture, useEased, useIsAt, useWoodTexture } from "./helpers";
import { Hotspot } from "./Hotspot";
import { Sign } from "./Sign";
import { Flask } from "./Personal";
import { crispMaps, preloadModel, useModel } from "./useModel";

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
    ctx.fillText("first posts coming soon", w / 2, h - 60);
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
      <Suspense fallback={null}>
        <NotebookModel cover={cover} />
      </Suspense>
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
      <Suspense fallback={null}>
        <PhotoModel tex={tex} />
      </Suspense>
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
      <Suspense fallback={null}>
        <ScarfModel />
      </Suspense>
    </group>
  );
}

/**
 * The bookcase itself, modelled in Blender: recessed side panels, base
 * moulding, stepped cornice, five shelves and a planked back. Its UVs are in
 * metres with the grain along u, so the wood textures repeat about every 2 m.
 */
function ShelfModel({ oak, backing }: { oak: Texture; backing: Texture }) {
  const object = useModel("bookshelf.glb", (mesh, mat) => {
    mesh.receiveShadow = true;
    if (mat.name === "Walnut") return new MeshStandardMaterial({ map: oak, roughness: 0.45 });
    if (mat.name === "WalnutBack") return new MeshStandardMaterial({ map: backing, roughness: 0.7 });
  }, { merge: true });
  return <primitive object={object} />;
}
preloadModel("bookshelf.glb");

export function Bookshelf() {
  // same walnut family as the trophy cabinet, so the room's furniture matches
  const oak = useWoodTexture("#6e4c31", [0.5, 0.5], 13);
  const backing = useWoodTexture("#3b2819", [0.5, 0.5], 17);
  return (
    <Hotspot href="/blog" label="the bookshelf" position={SHELF_POS} rotation={[0, SHELF_ROT, 0]} labelPosition={[0, H + 0.3, 0.4]}>
      <Suspense fallback={null}>
        <ShelfModel oak={oak} backing={backing} />
      </Suspense>

      {BOOKS.map(({ post, w, h, position, color }) => (
        <mesh key={post.slug} position={position} castShadow>
          <boxGeometry args={[w, h, 0.22]} />
          <meshStandardMaterial color={color} roughness={0.7} />
        </mesh>
      ))}

      <Sign text="BLOG" width={0.86} height={0.25} position={[0, H + 0.135, 0.06]} />
      {/* A few personal things so the shelf isn't bare until the posts arrive */}
      <Notebook />
      <Photo />
      <Scarf />
      {/* textbooks for the degree, lying on their side */}
      <Suspense fallback={null}>
        <TextbooksModel />
      </Suspense>
      <Flask position={[0.05, 0.58 + 0.02, 0.02]} />
    </Hotspot>
  );
}
