"use client";

import { useLayoutEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  CanvasTexture,
  Color,
  CylinderGeometry,
  DoubleSide,
  LatheGeometry,
  MeshBasicMaterial,
  Object3D,
  Path,
  RepeatWrapping,
  SRGBColorSpace,
  Shape,
  ShapeGeometry,
  Vector2,
  type InstancedMesh,
} from "three";
import { drawCrestBadge } from "@/lib/crest";
import { rng } from "./helpers";

/*
 * The ceiling, after the EA FC career-mode dressing room and the owner's club
 * references (Man Utd's glowing cove tray, Atlético's backlit crest): smooth
 * painted plasterboard, round recessed downlights in a grid, a curved navy
 * soffit where it meets the walls, and a recessed tray over the middle of the
 * room with an LED cove round its edge and the club crest lit inside it.
 * Everything here is unlit or emissive and lit by the baked light map: no
 * real-time lights.
 */

/** The room's shell, as in Room.tsx (kept here to avoid an import cycle). */
const H = 3.4;
const BACK = -5;
const FRONT = 9;
const HALF = 4.9;
const DEPTH = FRONT - BACK;
const MID_Z = (FRONT + BACK) / 2;

/** The recessed tray: its footprint on the ceiling and how deep it goes. */
export const COFFER = { x0: -2.5, x1: 2.5, z0: -3.3, z1: 2.7, depth: 0.3 };

/** A texture drawn once from a 2D draw function (module-level, shared). */
function canvasTexture(
  w: number,
  h: number,
  draw: (ctx: CanvasRenderingContext2D) => void,
) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

/** A soft round glow, white at the centre and clear at the rim (for additive halos). */
let halo: CanvasTexture | undefined;
function haloTexture() {
  halo ??= canvasTexture(128, 128, (ctx) => {
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    // opaque white to black: added on, the black adds nothing, so no edge can show
    for (let i = 0; i <= 8; i++) {
      const v = Math.round(255 * (1 - i / 8) ** 2);
      g.addColorStop(i / 8, `rgb(${v},${v},${v})`);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
  });
  return halo;
}

// ---------------------------------------------------------------- the plasterboard

/**
 * Painted plasterboard, one 1.2 x 2.4 m board per repeat: a warm off-white
 * with a faint low-frequency mottle (paint never lies perfectly even) and a
 * soft, wide taped joint at the board edges, drawn wide enough that the mips
 * keep it a calm line at grazing angles instead of a row of dots.
 */
export function usePlasterboard() {
  return useMemo(() => {
    const tex = canvasTexture(256, 512, (ctx) => {
      ctx.fillStyle = "#efece5";
      ctx.fillRect(0, 0, 256, 512);
      const r = rng(11);
      for (let i = 0; i < 40; i++) {
        const x = r() * 256;
        const y = r() * 512;
        const rad = 30 + r() * 70;
        const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
        const dark = r() < 0.5;
        g.addColorStop(
          0,
          dark ? "rgba(90,84,74,0.02)" : "rgba(255,255,255,0.03)",
        );
        g.addColorStop(1, "rgba(0,0,0,0)");
        ctx.fillStyle = g;
        // drawn at each wrapped offset so the mottle tiles seamlessly
        for (const ox of [-256, 0, 256])
          for (const oy of [-512, 0, 512]) {
            ctx.save();
            ctx.translate(ox, oy);
            ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
            ctx.restore();
          }
      }
      // the taped joint, split across the edges so it tiles: a faint shadow with soft shoulders
      const joint = (horizontal: boolean) => {
        const len = horizontal ? 512 : 256;
        for (const [from, dir] of [
          [0, 1],
          [len, -1],
        ] as const) {
          const g = horizontal
            ? ctx.createLinearGradient(0, from, 0, from + dir * 6)
            : ctx.createLinearGradient(from, 0, from + dir * 6, 0);
          g.addColorStop(0, "rgba(70,66,60,0.16)");
          g.addColorStop(0.4, "rgba(70,66,60,0.07)");
          g.addColorStop(1, "rgba(70,66,60,0)");
          ctx.fillStyle = g;
          if (horizontal) ctx.fillRect(0, dir > 0 ? 0 : 512 - 6, 256, 6);
          else ctx.fillRect(dir > 0 ? 0 : 256 - 6, 0, 6, 512);
        }
      };
      joint(true);
      joint(false);
    });
    tex.wrapS = tex.wrapT = RepeatWrapping;
    tex.repeat.set((HALF * 2) / 1.2, DEPTH / 2.4);
    return tex;
  }, []);
}

/**
 * The ceiling plane with the tray's opening cut out. Same frame and UVs as the
 * plane it replaced (0..1 across the room), so the baked light map still fits.
 * Local x is world x, local y is world z - MID_Z; it faces down once turned
 * by rotation-x = PI/2.
 */
export function useCeilingGeometry() {
  return useMemo(() => {
    const shape = new Shape();
    shape.moveTo(-HALF, -DEPTH / 2);
    shape.lineTo(HALF, -DEPTH / 2);
    shape.lineTo(HALF, DEPTH / 2);
    shape.lineTo(-HALF, DEPTH / 2);
    shape.closePath();
    const hole = new Path();
    // rotation-x = PI/2 sends local +y to world +z
    const y0 = COFFER.z0 - MID_Z;
    const y1 = COFFER.z1 - MID_Z;
    hole.moveTo(COFFER.x0, y0);
    hole.lineTo(COFFER.x0, y1);
    hole.lineTo(COFFER.x1, y1);
    hole.lineTo(COFFER.x1, y0);
    hole.closePath();
    shape.holes.push(hole);
    const geo = new ShapeGeometry(shape);
    const pos = geo.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = pos.getX(i) / (HALF * 2) + 0.5;
      uv[i * 2 + 1] = pos.getY(i) / DEPTH + 0.5;
    }
    geo.setAttribute("uv", new BufferAttribute(uv, 2));
    return geo;
  }, []);
}

// ---------------------------------------------------------------- downlights

/**
 * Where the downlights sit. The rows ~40 cm off the walls are exactly where
 * blender/bake_room.py put its downlights, so the scallops baked on the walls
 * get a visible source; the front field fills out the grid beyond the tray.
 */
const DOWNLIGHTS: [number, number][] = [
  ...[-2.75, -0.94, 0.94, 2.8].map((x) => [x, -4.6] as [number, number]),
  ...[-1, 1].flatMap((s) =>
    [-3.2, -1.2, 0.8, 2.8, 4.8, 6.8, 8.5].map(
      (z) => [s * 4.5, z] as [number, number],
    ),
  ),
  ...[-2.5, 0, 2.5].flatMap((x) =>
    [4.4, 6.6].map((z) => [x, z] as [number, number]),
  ),
];

let downlightParts:
  | {
      trim: LatheGeometry;
      trimMat: MeshBasicMaterial;
      lens: CylinderGeometry;
      lensMat: MeshBasicMaterial;
      haloMat: MeshBasicMaterial;
    }
  | undefined;

function getDownlightParts() {
  if (!downlightParts) {
    // the trim's profile, inner lip to outer edge (radius, height below the ceiling)
    const profile = [
      [0.056, -0.001],
      [0.058, -0.005],
      [0.063, -0.0075],
      [0.08, -0.0075],
      [0.087, -0.0055],
      [0.09, -0.001],
    ].map(([r, y]) => new Vector2(r, y));
    const trim = new LatheGeometry(profile, 48);
    // satin aluminium: the inner lip catches the lens, the flat face is a soft
    // grey-white, and it falls towards the ceiling's tone at the outer edge
    const trimTex = canvasTexture(4, 64, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 64);
      g.addColorStop(0, "#f6f2ea");
      g.addColorStop(0.25, "#c9c6c0");
      g.addColorStop(0.5, "#b9b7b3");
      g.addColorStop(0.8, "#c4c2bd");
      g.addColorStop(1, "#a9a7a2");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 4, 64);
    });
    trimTex.flipY = false;
    // the opal lens: warm white, a touch brighter in the middle, softer at the rim
    const lensTex = canvasTexture(128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, "#ffffff");
      g.addColorStop(0.55, "#fbf5ea");
      g.addColorStop(0.85, "#e8dcc8");
      g.addColorStop(1, "#bdb2a2");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 128, 128);
    });
    downlightParts = {
      trim,
      trimMat: new MeshBasicMaterial({ map: trimTex, side: DoubleSide }),
      // a short disc so the lens sits a few millimetres up inside the trim
      lens: new CylinderGeometry(0.057, 0.057, 0.002, 40, 1, false),
      lensMat: new MeshBasicMaterial({
        map: lensTex,
        color: new Color(1.0, 0.95, 0.86).multiplyScalar(1.35),
        toneMapped: false,
      }),
      haloMat: new MeshBasicMaterial({
        map: haloTexture(),
        color: "#fff0d8",
        transparent: true,
        opacity: 0.09,
        blending: AdditiveBlending,
        depthWrite: false,
      }),
    };
  }
  return downlightParts;
}

/** Round recessed downlights: one instanced mesh for the trims, one for the lenses, one for the halos. */
export function Downlights() {
  const trim = useRef<InstancedMesh>(null);
  const lens = useRef<InstancedMesh>(null);
  const glow = useRef<InstancedMesh>(null);
  const parts = getDownlightParts();
  // a flat disc facing down for the halo
  const disc = useMemo(() => {
    const s = new Shape();
    s.absarc(0, 0, 0.34, 0, Math.PI * 2, false);
    const g = new ShapeGeometry(s, 24);
    const pos = g.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = pos.getX(i) / 0.68 + 0.5;
      uv[i * 2 + 1] = pos.getY(i) / 0.68 + 0.5;
    }
    g.setAttribute("uv", new BufferAttribute(uv, 2));
    g.rotateX(Math.PI / 2);
    return g;
  }, []);
  useLayoutEffect(() => {
    const o = new Object3D();
    DOWNLIGHTS.forEach(([x, z], i) => {
      o.position.set(x, H, z);
      o.updateMatrix();
      trim.current?.setMatrixAt(i, o.matrix);
      // the halo hugs the ceiling, just under it
      o.position.set(x, H - 0.0015, z);
      o.updateMatrix();
      glow.current?.setMatrixAt(i, o.matrix);
      o.position.set(x, H - 0.0045, z);
      o.updateMatrix();
      lens.current?.setMatrixAt(i, o.matrix);
    });
    for (const m of [trim.current, lens.current, glow.current]) {
      if (!m) continue;
      m.instanceMatrix.needsUpdate = true;
      m.computeBoundingSphere();
    }
  }, []);
  const n = DOWNLIGHTS.length;
  return (
    <>
      <instancedMesh
        ref={glow}
        args={[disc, parts.haloMat, n]}
        renderOrder={2}
        frustumCulled={false}
      />
      <instancedMesh
        ref={trim}
        args={[parts.trim, parts.trimMat, n]}
        frustumCulled={false}
      />
      <instancedMesh
        ref={lens}
        args={[parts.lens, parts.lensMat, n]}
        frustumCulled={false}
      />
    </>
  );
}

// ---------------------------------------------------------------- soffit

/**
 * A curved navy soffit where the ceiling meets the back and side walls, like
 * the coloured band in the EA FC room: a quarter-round about 26 cm across,
 * satin, hiding the walls' cove channel inside it. The bands are quarter
 * cylinders; where two meet in a corner their curves cross in a clean mitre.
 */
const SOFFIT_R = 0.26;

export function Soffit() {
  const geos = useMemo(() => {
    const seg = 24;
    const back = new CylinderGeometry(
      SOFFIT_R,
      SOFFIT_R,
      HALF * 2,
      seg,
      1,
      false,
      -Math.PI / 2,
      Math.PI / 2,
    );
    // left wall: bulges +x and down
    const left = new CylinderGeometry(
      SOFFIT_R,
      SOFFIT_R,
      DEPTH,
      seg,
      1,
      false,
      0,
      Math.PI / 2,
    );
    // right wall: bulges -x and down
    const right = new CylinderGeometry(
      SOFFIT_R,
      SOFFIT_R,
      DEPTH,
      seg,
      1,
      false,
      -Math.PI / 2,
      Math.PI / 2,
    );
    return { back, left, right };
  }, []);
  // satin navy: a soft sheen from the room's reflections, never glossy
  const mat = (
    <meshStandardMaterial
      color="#132257"
      roughness={0.42}
      metalness={0}
      envMapIntensity={0.9}
    />
  );
  return (
    <group>
      {/* axis along x: local x (r sin) becomes world y, local z (r cos) stays z */}
      <mesh
        geometry={geos.back}
        position={[0, H, BACK]}
        rotation-z={Math.PI / 2}
      >
        {mat}
      </mesh>
      {/* axis along z: local x stays x, local z (r cos) becomes world -y */}
      <mesh
        geometry={geos.left}
        position={[-HALF, H, MID_Z]}
        rotation-x={Math.PI / 2}
      >
        {mat}
      </mesh>
      <mesh
        geometry={geos.right}
        position={[HALF, H, MID_Z]}
        rotation-x={Math.PI / 2}
      >
        {mat}
      </mesh>
    </group>
  );
}

// ---------------------------------------------------------------- the tray and its cove

/** The tray's LED: a soft club blue, low, like Man Utd's red cove in the club's own colours. */
const COVE = new Color("#4a7bff");

/** The tray ceiling: deep navy, with the cove's light washing in from every edge. */
function trayTexture(w: number, d: number) {
  const px = 64; // per metre
  return canvasTexture(Math.round(w * px), Math.round(d * px), (ctx) => {
    const W = Math.round(w * px);
    const D = Math.round(d * px);
    ctx.fillStyle = "#121b3c";
    ctx.fillRect(0, 0, W, D);
    ctx.globalCompositeOperation = "lighter";
    const reach = 0.9 * px;
    const edges: [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ][] = [
      [0, 0, 0, reach, 0, 0, W, reach],
      [0, D, 0, D - reach, 0, D - reach, W, reach],
      [0, 0, reach, 0, 0, 0, reach, D],
      [W, 0, W - reach, 0, W - reach, 0, reach, D],
    ];
    for (const [x0, y0, x1, y1, rx, ry, rw, rh] of edges) {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, "rgba(70,110,230,0.55)");
      g.addColorStop(0.3, "rgba(50,80,190,0.2)");
      g.addColorStop(1, "rgba(30,50,140,0)");
      ctx.fillStyle = g;
      ctx.fillRect(rx, ry, rw, rh);
    }
  });
}

/**
 * The tray's walls: the LED line along the lip (bright, soft-edged) and its
 * wash fading up the wall into the navy.
 */
let coveTex: CanvasTexture | undefined;
function coveTexture() {
  coveTex ??= canvasTexture(4, 128, (ctx) => {
    // drawn top (y=0) to bottom (y=128); the plane's v runs bottom-up, flipY handles it
    const g = ctx.createLinearGradient(0, 0, 0, 128);
    g.addColorStop(0, "#26346c");
    g.addColorStop(0.45, "#3d5bbd");
    g.addColorStop(0.72, "#7a9cff");
    g.addColorStop(0.8, "#e6eeff");
    g.addColorStop(0.9, "#ffffff");
    g.addColorStop(0.95, "#9ab4ff");
    g.addColorStop(1, "#3a4f9a");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 128);
  });
  return coveTex;
}

/** The crest, drawn large on a transparent canvas. */
let crestTex: CanvasTexture | undefined;
function crestTexture() {
  if (!crestTex) {
    const font =
      getComputedStyle(document.documentElement)
        .getPropertyValue("--font-cormorant")
        .trim() || "serif";
    crestTex = canvasTexture(1024, 1228, (ctx) => {
      drawCrestBadge(ctx, 512, 614, 1000, { font });
    });
  }
  return crestTex;
}

/** The glow round the light box: full under the box, fading out past its rim. */
let rimGlowTex: CanvasTexture | undefined;
function rimGlowTexture() {
  rimGlowTex ??= canvasTexture(256, 256, (ctx) => {
    const g = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    g.addColorStop(0, "rgb(255,255,255)");
    g.addColorStop(0.62, "rgb(255,255,255)");
    for (let i = 1; i <= 8; i++) {
      const v = Math.round(255 * (1 - i / 8) ** 1.8);
      g.addColorStop(0.62 + (0.38 * i) / 8, `rgb(${v},${v},${v})`);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 256);
  });
  return rimGlowTex;
}

/** The light box behind the crest: warm opal, brightest in the middle, with a gold rim. */
let discTex: CanvasTexture | undefined;
function discTexture() {
  discTex ??= canvasTexture(512, 512, (ctx) => {
    const g = ctx.createRadialGradient(256, 256, 0, 256, 256, 256);
    g.addColorStop(0, "#fff6e4");
    g.addColorStop(0.7, "#f6e2bd");
    g.addColorStop(0.9, "#e5c58c");
    g.addColorStop(0.935, "#c9a55a");
    g.addColorStop(0.965, "#f1d897");
    g.addColorStop(1, "#8d6e33");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(256, 256, 255, 0, Math.PI * 2);
    ctx.fill();
  });
  return discTex;
}

/**
 * The illuminated crest, set in the tray like Atlético's: the crest on a round
 * warm light box, with a halo on the tray around it. The overview camera
 * sees the ceiling at only about 13 degrees, where a crest flat on the ceiling
 * squashed to a sliver, so the light box is tipped ~15 degrees towards the
 * room, its near edge tucked up into the tray.
 */
const CREST_TILT = (15 * Math.PI) / 180;
const DISC_R = 0.98;

function CeilingCrest({ z }: { z: number }) {
  const crest = crestTexture();
  const disc = discTexture();
  const top = H + COFFER.depth;
  // the disc's near edge just under the tray ceiling
  const y = top - 0.03 - DISC_R * Math.sin(CREST_TILT);
  return (
    <>
      {/* its backlight spilling across the tray ceiling round it */}
      <mesh
        position={[0, top - 0.004, z - 0.35]}
        rotation-x={Math.PI / 2}
        renderOrder={2}
      >
        <planeGeometry args={[3.6, 3.6]} />
        <meshBasicMaterial
          map={rimGlowTexture()}
          color="#ffc070"
          transparent
          opacity={0.4}
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <group position={[0, y, z]} rotation-x={Math.PI / 2 - CREST_TILT}>
        {/* the light box's satin-gold edge */}
        <mesh rotation-x={Math.PI / 2} position-z={-0.02}>
          <cylinderGeometry args={[DISC_R, DISC_R, 0.04, 64, 1, true]} />
          <meshStandardMaterial
            color="#b8924a"
            metalness={0.8}
            roughness={0.35}
            side={DoubleSide}
          />
        </mesh>
        <mesh renderOrder={3}>
          <circleGeometry args={[DISC_R, 64]} />
          <meshBasicMaterial
            map={disc}
            color={new Color(1, 0.97, 0.92).multiplyScalar(0.88)}
            toneMapped={false}
          />
        </mesh>
        {/* the crest, 1.4 m tall (the badge is 1:1.2) */}
        <mesh position-z={0.004} renderOrder={4}>
          <planeGeometry
            args={[(1.4 / 1.2) * (1024 / 1000), 1.4 * (1228 / 1200)]}
          />
          <meshBasicMaterial
            map={crest}
            transparent
            toneMapped={false}
            color={new Color(1, 1, 1).multiplyScalar(1.08)}
            depthWrite={false}
          />
        </mesh>
      </group>
    </>
  );
}

/**
 * The recessed tray over the middle of the room: navy inside, an LED cove
 * line round its lip washing up its walls and across its ceiling, and the
 * crest lit at its centre. Six draws.
 */
export function Coffer() {
  const { x0, x1, z0, z1, depth } = COFFER;
  const w = x1 - x0;
  const d = z1 - z0;
  const cx = (x0 + x1) / 2;
  const cz = (z0 + z1) / 2;
  const tray = useMemo(() => trayTexture(w, d), [w, d]);
  const cove = useMemo(() => {
    const m = new MeshBasicMaterial({
      map: coveTexture(),
      color: COVE.clone()
        .lerp(new Color(1, 1, 1), 0.5)
        .multiplyScalar(0.92),
      toneMapped: false,
    });
    return m;
  }, []);
  const yMid = H + depth / 2;
  return (
    <group>
      {/* tray ceiling */}
      <mesh position={[cx, H + depth, cz]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[w, d]} />
        <meshBasicMaterial map={tray} />
      </mesh>
      {/* the four walls, each facing into the tray */}
      <mesh position={[cx, yMid, z0]} material={cove}>
        <planeGeometry args={[w, depth]} />
      </mesh>
      <mesh position={[cx, yMid, z1]} rotation-y={Math.PI} material={cove}>
        <planeGeometry args={[w, depth]} />
      </mesh>
      <mesh position={[x0, yMid, cz]} rotation-y={Math.PI / 2} material={cove}>
        <planeGeometry args={[d, depth]} />
      </mesh>
      <mesh position={[x1, yMid, cz]} rotation-y={-Math.PI / 2} material={cove}>
        <planeGeometry args={[d, depth]} />
      </mesh>
      <CeilingCrest z={cz - 0.2} />
    </group>
  );
}
