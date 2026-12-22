"use client";

import { useMemo } from "react";
import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  Color,
  DoubleSide,
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  MultiplyBlending,
  NoColorSpace,
  Object3D,
  PlaneGeometry,
  SRGBColorSpace,
  type BufferGeometry,
  type Material,
  type Texture,
} from "three";
import { drawCrestBadge } from "@/lib/crest";
import { LOOK } from "./looks";
import { ROOM } from "./Room";
import { nineSlice } from "./Sign";
import { Optional } from "./Optional";
import { rng, useCanvasTexture } from "./helpers";
import { grained, lacquer, surfaceMaterial, useSurface, type Surface } from "./surfaces";
import { crispOnCompile, preloadModel, useModel } from "./useModel";

/*
 * The rest of the squad's lockers: unnamed timber lockers that carry the run
 * from the five named ones round the room, as in a real club dressing room
 * (and every EA FC one), where oak lockers line the walls wall to wall. Each
 * is the same Blender model as the named lockers (locker.glb), with the club
 * crest on its backlit plate in place of a name and an empty hanger on the rail.
 *
 * They're scenery, not stations: nothing here catches clicks, and the whole
 * run is drawn as one instanced mesh per material (about twenty draw calls
 * for all twelve lockers), with one shared crest texture and no lights.
 */

// as in Lockers.tsx
const LW = 0.94; // the model's frame, side to side
const LD = 0.5;
const LH = 2.2;
const OAK = "#8c6a4b";
// honey oak, a touch less orange than raw timber
const TIMBER = "#c2a07a";
const PLATE: [number, number] = [0.86, 0.2];
const MODEL_PLATE: [number, number] = [0.44, 0.11];
// the plate on the narrow lockers either side of the named run
const NARROW_PLATE = 0.4;

type Slot = { x: number; z: number; ry: number; w: number };

const { BACK, HALF } = ROOM;
// side lockers stand clear of the wall panelling's oak rail (7.5 cm proud)
const SIDE_X = HALF - LD / 2 - 0.08;
const LEFT = Math.PI / 2; // facing +x, into the room
const RIGHT = -Math.PI / 2;
const run = (from: number, n: number) => Array.from({ length: n }, (_, i) => from + LW / 2 + i * LW);

const SLOTS: Slot[] = [
  // back wall: narrow lockers filling the gaps between the named run's end
  // panels (x +-2.39) and the tunnel portal (to -2.99) and the cabinet (from 2.95)
  { x: -2.69, z: BACK + LD / 2 + 0.06, ry: 0, w: 0.58 },
  { x: 2.67, z: BACK + LD / 2 + 0.06, ry: 0, w: 0.54 },
  // left wall: round the corner from the tunnel to the boot room (z -4.9 to -3.02),
  // then on from just in front of the boot room towards the camera
  ...run(-4.9, 2).map((z) => ({ x: -SIDE_X, z, ry: LEFT, w: LW })),
  // starting one locker further forward, so none hides the boot room's cork board from the room view
  ...run(-1.25 + LW, 3).map((z) => ({ x: -SIDE_X, z, ry: LEFT, w: LW })),
  // right wall: one behind the tactics board, clear of the cabinet's right
  // door, which swings open through z -4.41 to -3.69 on the Projects page;
  // then on from just past the board's near foot
  ...run(-3.64, 1).map((z) => ({ x: SIDE_X, z, ry: RIGHT, w: LW })),
  ...run(-0.15, 3).map((z) => ({ x: SIDE_X, z, ry: RIGHT, w: LW })),
];

const noHit = () => null;

const place = new Object3D();
/** Where a locker stands, and (for the cubicle itself) how much it's narrowed. */
function slotMatrix(s: Slot, narrow = false) {
  place.position.set(s.x, 0, s.z);
  place.rotation.set(0, s.ry, 0);
  place.scale.set(narrow ? s.w / LW : 1, 1, 1);
  place.updateMatrix();
  return place.matrix.clone();
}

/** One mesh drawing `geometry` at every matrix (each matrix times `local`), never hit by the pointer. */
function instanced(geometry: BufferGeometry, material: Material, matrices: Matrix4[], local?: Matrix4) {
  const mesh = new InstancedMesh(geometry, material, matrices.length);
  const m = new Matrix4();
  matrices.forEach((mat, i) => mesh.setMatrixAt(i, local ? m.multiplyMatrices(mat, local) : mat));
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.raycast = noHit;
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  mesh.name = `side-lockers-${(material as Material).name || geometry.type}`;
  return mesh;
}

/** Every visible part of a model as [geometry in the model's own space, material, name]. */
function parts(root: Object3D) {
  root.updateMatrixWorld(true);
  const toRoot = new Matrix4().copy(root.matrixWorld).invert();
  const out: { geometry: BufferGeometry; material: Material; name: string; local: Matrix4 }[] = [];
  root.traverse((o) => {
    const m = o as Mesh;
    if (!m.isMesh || !m.visible || Array.isArray(m.material)) return;
    out.push({ geometry: m.geometry, material: m.material, name: m.name, local: new Matrix4().multiplyMatrices(toRoot, m.matrixWorld) });
  });
  return out;
}

// Copies of Lockers.tsx's private helpers, so this file can stand alone.

/** Navy leather for the seats (see Lockers.tsx). */
function leather(mat: MeshStandardMaterial, vinyl: Surface) {
  const g = grained(mat, vinyl);
  return new MeshPhysicalMaterial({
    map: g.map,
    color: g.color,
    roughness: 0.52,
    bumpMap: g.map,
    bumpScale: 0.5,
    clearcoat: 0.22,
    clearcoatRoughness: 0.42,
    sheen: 0.3,
    sheenRoughness: 0.55,
    sheenColor: "#7b8fd6",
  });
}

/** The slatted oak back of a cubicle with its soft occlusion baked in (see Lockers.tsx). */
function useCubicleBack() {
  return useCanvasTexture(
    320,
    760,
    (ctx, w, h) => {
      const r = rng(41);
      ctx.fillStyle = OAK;
      ctx.fillRect(0, 0, w, h);
      for (let i = 0; i < 260; i++) {
        const x = r() * w;
        ctx.fillStyle = r() < 0.6 ? `rgba(40,22,10,${0.03 + r() * 0.05})` : `rgba(255,232,205,${0.02 + r() * 0.03})`;
        ctx.fillRect(x, 0, 0.6 + r() * 1.4, h);
      }
      const slats = 6;
      for (let i = 1; i < slats; i++) {
        const x = (i * w) / slats;
        ctx.fillStyle = "rgba(25,14,6,0.55)";
        ctx.fillRect(x - 1.5, 0, 3, h);
        ctx.fillStyle = "rgba(255,235,210,0.12)";
        ctx.fillRect(x + 1.5, 0, 1.2, h);
      }
      const shade = (x0: number, y0: number, x1: number, y1: number, a: number) => {
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, `rgba(6,8,20,${a})`);
        g.addColorStop(1, "rgba(6,8,20,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      };
      shade(0, 0, 0, h * 0.2, 0.6);
      shade(0, 0, w * 0.16, 0, 0.42);
      shade(w, 0, w * 0.84, 0, 0.42);
      shade(0, h, 0, h * 0.72, 0.35);
    },
    undefined,
    1,
  );
}

let shadeTexture: CanvasTexture | null = null;
/**
 * The shade on an empty cubicle's slatted back: darkest right under the shelf
 * and into the side corners, as the baked named lockers have. Multiplied over
 * the live light; the grey levels are the shade factors themselves.
 */
function getShadeTexture() {
  if (!shadeTexture) {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 128;
    const ctx = c.getContext("2d")!;
    ctx.fillStyle = "#c4c4c4";
    ctx.fillRect(0, 0, 64, 128);
    const top = ctx.createLinearGradient(0, 0, 0, 48);
    top.addColorStop(0, "rgba(0,0,0,0.55)");
    top.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = top;
    ctx.fillRect(0, 0, 64, 48);
    for (const [x0, x1] of [[0, 12], [64, 52]]) {
      const side = ctx.createLinearGradient(x0, 0, x1, 0);
      side.addColorStop(0, "rgba(0,0,0,0.4)");
      side.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = side;
      ctx.fillRect(Math.min(x0, x1), 0, 12, 128);
    }
    shadeTexture = new CanvasTexture(c);
    shadeTexture.colorSpace = NoColorSpace;
  }
  return shadeTexture;
}

let washTexture: CanvasTexture | null = null;
/** The shelf LED's light, falling off down the slats and towards the sides (see Lockers.tsx). */
function getWashTexture() {
  if (!washTexture) {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    const v = ctx.createLinearGradient(0, 0, 0, 256);
    for (let i = 0; i <= 8; i++) v.addColorStop(i / 8, `rgba(255,255,255,${(1 - i / 8) ** 1.8})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, 64, 256);
    ctx.globalCompositeOperation = "destination-in";
    const hz = ctx.createLinearGradient(0, 0, 64, 0);
    hz.addColorStop(0, "rgba(0,0,0,0.25)");
    hz.addColorStop(0.3, "rgba(0,0,0,1)");
    hz.addColorStop(0.7, "rgba(0,0,0,1)");
    hz.addColorStop(1, "rgba(0,0,0,0.25)");
    ctx.fillStyle = hz;
    ctx.fillRect(0, 0, 64, 256);
    washTexture = new CanvasTexture(c);
    washTexture.colorSpace = SRGBColorSpace;
  }
  return washTexture;
}

/** The club crest alone on a backlit navy plate: one texture shared by every unnamed locker. */
function useCrestPlate() {
  const aspect = PLATE[0] / PLATE[1];
  return useCanvasTexture(128 * aspect, 128, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#2a4aa8");
    g.addColorStop(1, "#16296e");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    const font = getComputedStyle(document.documentElement).getPropertyValue("--font-cormorant").trim() || "serif";
    // about three quarters of the plate's height, clear of the frame's lip
    const size = (h * 0.74) / 1.2;
    drawCrestBadge(ctx, w / 2, h / 2, size, { font });
  });
}

/** A plate `width` wide showing the middle of the crest texture, so the crest is never squashed. */
function plateGeometry(width: number) {
  const geo = new PlaneGeometry(width, PLATE[1]);
  const uv = geo.attributes.uv;
  const k = width / PLATE[0];
  for (let i = 0; i < uv.count; i++) uv.setX(i, 0.5 + (uv.getX(i) - 0.5) * k);
  uv.needsUpdate = true;
  return geo;
}

function Run({ oak, vinyl, back, plate }: { oak: Surface; vinyl: Surface; back: Texture; plate: Texture }) {
  const locker = useModel(
    "locker.glb",
    (mesh, mat) => {
      if (mesh.name === "Rail" || mesh.name === "RailBrackets") mesh.position.z -= 0.05;
      if (mat.name === "Back") {
        const tex = back.clone();
        tex.flipY = false; // glTF UVs
        tex.needsUpdate = true;
        return new MeshStandardMaterial({ map: tex, roughness: 0.6 });
      }
      if (mat.name === "Oak") return surfaceMaterial(oak, { color: OAK, roughness: 0.5, varnish: 0.45 });
      if (mat.name === "Navy" && mat instanceof MeshStandardMaterial)
        return LOOK.lockers === "timber" ? surfaceMaterial(oak, { color: TIMBER, roughness: 0.5, varnish: 0.3 }) : lacquer(mat);
      if (mat.name === "Cushion" && mat instanceof MeshStandardMaterial) return leather(mat, vinyl);
      if (mat.name === "Piping" && mat instanceof MeshStandardMaterial) return grained(mat, vinyl);
      if (mat.name === "Downlight") return new MeshBasicMaterial({ color: new Color(1, 1, 1.05), toneMapped: false });
    },
    // the end named locker's baked light, which is the same model, on the shelf
    // and seat board. The frame stays live (its outer sides were baked against
    // neighbours) and so does the back (it carries that locker's shirt's
    // shadow); the back's shade is drawn over it instead (getShadeTexture).
    { merge: true, light: "locker-0", only: /^Oak$/ },
  );
  const hanger = useModel("hanger.glb", undefined, { merge: true });

  const group = useMemo(() => {
    const g = new Group();
    g.name = "side-lockers";
    const all = SLOTS.map((s) => slotMatrix(s));
    const narrowed = SLOTS.map((s) => slotMatrix(s, s.w < LW));
    const variants = [
      { width: PLATE[0], slots: SLOTS.map((s, i) => (s.w < LW ? -1 : i)).filter((i) => i >= 0) },
      { width: NARROW_PLATE, slots: SLOTS.map((s, i) => (s.w < LW ? i : -1)).filter((i) => i >= 0) },
    ].filter((v) => v.slots.length);

    for (const p of parts(locker)) {
      if (p.name === "NameplateFrame") {
        // the frame grows with the plate, keeping its modelled rim (unscaled on narrow lockers)
        for (const v of variants) {
          const geo = nineSlice(p.geometry, (v.width - MODEL_PLATE[0]) / 2, (PLATE[1] - MODEL_PLATE[1]) / 2);
          g.add(instanced(geo, p.material, v.slots.map((i) => all[i]), p.local));
        }
        continue;
      }
      g.add(instanced(p.geometry, p.material, narrowed, p.local));
    }
    // an empty hanger on each rail
    const onRail = new Matrix4().makeTranslation(0, 1.38, -LD / 2 + 0.14);
    for (const p of parts(hanger)) g.add(instanced(p.geometry, p.material, all, new Matrix4().multiplyMatrices(onRail, p.local)));

    // the crest plates, backlit like the named ones
    const plateMat = LOOK.backlight
      ? new MeshBasicMaterial({ map: plate, color: new Color(0.9, 0.88, 0.84), toneMapped: false })
      : new MeshStandardMaterial({ map: plate, roughness: 0.85, envMapIntensity: 0.5 });
    plateMat.onBeforeCompile = crispOnCompile;
    const atPlate = new Matrix4().makeTranslation(0, LH - 0.1, LD / 2 + 0.022);
    for (const v of variants) g.add(instanced(plateGeometry(v.width), plateMat, v.slots.map((i) => all[i]), atPlate));

    // the shade on the slatted back, under the shelf and into the corners
    const shade = new MeshBasicMaterial({
      map: getShadeTexture(),
      transparent: true,
      premultipliedAlpha: true,
      blending: MultiplyBlending,
      depthWrite: false,
      toneMapped: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    g.add(instanced(new PlaneGeometry(LW - 0.06, 1.3), shade, narrowed, new Matrix4().makeTranslation(0, 1.85 - 0.65, -LD / 2 + 0.022)));

    if (LOOK.backlight) {
      // the warm LED strip under the shelf and its wash down the slats
      g.add(
        instanced(
          new BoxGeometry(LW - 0.12, 0.006, 0.014),
          new MeshBasicMaterial({ color: new Color(1.25, 1.05, 0.78), toneMapped: false }),
          narrowed,
          new Matrix4().makeTranslation(0, 1.843, 0.19),
        ),
      );
      const wash = new MeshBasicMaterial({
        map: getWashTexture(),
        color: "#ffc98a",
        transparent: true,
        opacity: 0.3,
        blending: AdditiveBlending,
        depthWrite: false,
        side: DoubleSide,
      });
      g.add(instanced(new PlaneGeometry(LW - 0.08, 1.1), wash, narrowed, new Matrix4().makeTranslation(0, 1.84 - 0.55, -LD / 2 + 0.035)));
    }
    return g;
  }, [locker, hanger, plate]);

  return <primitive object={group} />;
}
preloadModel("locker.glb");
preloadModel("hanger.glb");

/** The squad's other lockers, round the back and side walls. Purely scenery. */
export function SideLockers() {
  const oak = useSurface("oak", [1, 2.4], 0.7);
  const vinyl = useSurface("vinyl", [22, 22]);
  const back = useCubicleBack();
  const plate = useCrestPlate();
  return (
    <Optional>
      <Run oak={oak} vinyl={vinyl} back={back} plate={plate} />
    </Optional>
  );
}
