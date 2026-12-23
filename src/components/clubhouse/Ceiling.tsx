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
/** Whether the ceiling has the recessed coffer (off: a flat painted ceiling, like the references). */
export const WITH_COFFER = false;
export const COFFER = { x0: -2.2, x1: 2.2, z0: -3.0, z1: 1.6, depth: 0.16 };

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
    // the coffer was taken out (the owner found it odd): a flat ceiling, so no opening
    if (WITH_COFFER) shape.holes.push(hole);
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
export const DOWNLIGHTS: [number, number][] = [
  ...[-2.75, -0.94, 0.94, 2.8].map((x) => [x, -4.6] as [number, number]),
  ...[-1, 1].flatMap((s) =>
    [-3.2, -1.2, 0.8, 2.8, 4.8, 6.8, 8.5].map(
      (z) => [s * 4.5, z] as [number, number],
    ),
  ),
  ...[-2.5, 0, 2.5].flatMap((x) =>
    [4.4, 6.6].map((z) => [x, z] as [number, number]),
  ),
  // two rows down the middle of the room, over the walkway from the door to the bench
  ...[-1.6, 1.6].flatMap((x) =>
    [-2.6, -0.4, 1.8].map((z) => [x, z] as [number, number]),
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
        color: new Color(1.0, 0.95, 0.86).multiplyScalar(2.4),
        toneMapped: false,
      }),
      haloMat: new MeshBasicMaterial({
        map: haloTexture(),
        color: "#fff0d8",
        transparent: true,
        opacity: 0.16,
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

// ---------------------------------------------------------------- cove light

/**
 * A hidden LED run where the soffit meets the ceiling, as in a modern club
 * dressing room: a thin warm line of light at the soffit's edge, and the glow
 * it throws washing across the ceiling and fading a metre in. Gives the
 * ceiling a lit edge and a gradient instead of one flat grey. All unlit.
 */
const COVE_REACH = 1.0;
let coveGlow: CanvasTexture | undefined;
function getCoveTexture() {
  coveGlow ??= canvasTexture(4, 128, (ctx) => {
    // brightest at the canvas's bottom (the soffit's edge), easing out into the room
    const g = ctx.createLinearGradient(0, 128, 0, 0);
    for (let i = 0; i <= 8; i++) {
      const v = Math.round(255 * (1 - i / 8) ** 2.2);
      g.addColorStop(i / 8, `rgb(${v},${v},${v})`);
    }
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 128);
  });
  return coveGlow;
}

function CoveRun({ length, position, turn }: { length: number; position: [number, number, number]; turn: number }) {
  const glow = getCoveTexture();
  return (
    // the soffit's edge runs along local x at z = 0; the room lies towards +z
    <group position={position} rotation-y={turn}>
      <mesh position={[0, H - 0.004, COVE_REACH / 2]} rotation-x={Math.PI / 2} renderOrder={2}>
        <planeGeometry args={[length, COVE_REACH]} />
        <meshBasicMaterial map={glow} color="#ffd6a0" transparent opacity={0.42} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
      <mesh position={[0, H - 0.006, 0.006]}>
        <boxGeometry args={[length, 0.012, 0.012]} />
        <meshBasicMaterial color={new Color(1.35, 1.12, 0.86)} toneMapped={false} />
      </mesh>
    </group>
  );
}

export function CoveLight() {
  const sideFrom = BACK + SOFFIT_R + COVE_REACH;
  const sideLen = FRONT - sideFrom;
  const sideMid = (sideFrom + FRONT) / 2;
  return (
    <>
      <CoveRun length={HALF * 2 - SOFFIT_R * 2} position={[0, 0, BACK + SOFFIT_R]} turn={0} />
      {/* the side runs start past the back run's glow, so the corners aren't lit twice */}
      <CoveRun length={sideLen} position={[-HALF + SOFFIT_R, 0, sideMid]} turn={Math.PI / 2} />
      <CoveRun length={sideLen} position={[HALF - SOFFIT_R, 0, sideMid]} turn={-Math.PI / 2} />
    </>
  );
}

// ---------------------------------------------------------------- the tray and its cove


/** The tray ceiling: deep navy, with the cove's light washing in from every edge. */
function trayTexture(w: number, d: number) {
  const px = 64; // per metre
  return canvasTexture(Math.round(w * px), Math.round(d * px), (ctx) => {
    const W = Math.round(w * px);
    const D = Math.round(d * px);
    // a softly lit recess, a shade deeper than the ceiling around it (navy read as a hole)
    ctx.fillStyle = "#6d7690";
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
      g.addColorStop(0, "rgba(120,150,255,0.35)");
      g.addColorStop(0.35, "rgba(110,140,240,0.1)");
      g.addColorStop(1, "rgba(100,130,230,0)");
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
    // a fine club-blue LED line at the lip, with only a short wash up the tray wall
    g.addColorStop(0, "#6d7690");
    g.addColorStop(0.6, "#7a88b4");
    g.addColorStop(0.82, "#9fb4ff");
    g.addColorStop(0.9, "#e4ebff");
    g.addColorStop(0.96, "#9fb4ff");
    g.addColorStop(1, "#5d6a94");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 128);
  });
  return coveTex;
}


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
      color: new Color(0.82, 0.84, 0.92), // a touch gentler than full strength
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
    </group>
  );
}
