"use client";

import { useRoomReady } from "@/lib/roomReady";
import { useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  Color,
  CylinderGeometry,
  MathUtils,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  Raycaster,
  Sphere,
  Vector3,
  type BufferGeometry,
  type Group,
  type Intersection,
  type Mesh,
  type Object3D,
  type Texture,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { C, face, useCanvasTexture } from "./helpers";
import { TYPE } from "./looks";
import { crispMaps, preloadModel, useModel } from "./useModel";
import { Optional } from "./Optional";

// The plaque in sign.glb is modelled 1 x 0.24 m. Its Face (where the words go)
// is modelled 22 mm in from every edge, tucked under the gold frame, where the
// frame's inner lip dips through it. It's trimmed to end at the frame's inner
// edge, 28 mm in: it looks the same, the two surfaces never cross, and the
// canvas covers only the part you can see.
// Every sign is drawn this much larger than its nominal size, bottom edge kept in place.
const SIGN_SCALE = 1.35;
const MODEL_W = 1;
const MODEL_H = 0.24;
const FACE_TRIM = 0.006;
const FACE_INSET = 2 * (0.022 + FACE_TRIM);

/**
 * Sizes the plaque by 9-slicing instead of scaling: each half moves outwards
 * (by dx, dy), so the corners, bevels and the gold frame keep their modelled
 * size. The model has no vertices near the middle, so nothing in between gets
 * stretched oddly. Works on a copy: every use of a model shares its geometry.
 */
export function nineSlice(source: BufferGeometry, dx: number, dy: number) {
  const geo = source.clone();
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    pos.setXY(i, x + Math.sign(x) * dx, y + Math.sign(y) * dy);
  }
  pos.needsUpdate = true;
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Tilts the gold frame's normals halfway towards the front. Its profile has
 * millimetre steps that are under a pixel wide from across the room, and the
 * ones facing down reflected the black below the room's light panels: they
 * flickered as a dashed black line. Softened, they shade like the rest.
 */
function softenNormals(geo: BufferGeometry) {
  const n = geo.attributes.normal;
  for (let i = 0; i < n.count; i++) {
    const x = n.getX(i);
    const y = n.getY(i);
    const z = n.getZ(i) + 1;
    const l = Math.hypot(x, y, z);
    n.setXYZ(i, x / l, y / l, z / l);
  }
  n.needsUpdate = true;
}

/** The plaque, modelled in Blender: bevelled navy body, raised gold frame, shadow-gap mount. */
function SignModel({ width, height, tex, glow }: { width: number; height: number; tex: Texture; glow: number }) {
  const object = useModel("sign.glb", (mesh, mat) => {
    const trim = mesh.name === "Face" ? FACE_TRIM : 0;
    mesh.geometry = nineSlice(mesh.geometry, (width - MODEL_W) / 2 - trim, (height - MODEL_H) / 2 - trim);
    // the lettering; the Face's UVs follow three's convention, so no flip
    if (mesh.name === "Face") {
      // Matte enamel: a satin face caught the locker and cabinet spotlights as
      // a grey sheen over the navy, which washed the lettering out.
      // Unlit, so every sign reads the same whatever light falls on it (lit,
      // the warm spots turned some plates brown and left others black).
      return crispMaps(new MeshBasicMaterial({ map: tex, color: new Color(0.9 + glow * 0.2, 0.9 + glow * 0.2, 0.9 + glow * 0.2) }));
    }
    if (mat.name === "SignGold") {
      softenNormals(mesh.geometry);
      // satin, not mirror-polished (that reads as black here), and glowing a
      // little with the lettering, as the painted brass edge used to
      // brushed steel edge, no glow: a fixture, not a menu button
      return new MeshStandardMaterial({ color: "#a7afbb", metalness: 1, roughness: 0.38, envMapIntensity: 2 });
    }
    if (mat.name === "SignNavy") return new MeshStandardMaterial({ color: "#2a313c", metalness: 0.7, roughness: 0.5 });
  }, { merge: true });
  return <primitive object={object} />;
}
preloadModel("sign.glb");

// The plaque's back face (its recessed mount), from the model.
const BACK_Z = -0.0125;

/**
 * How each sign is held up. Signs are placed by the objects they label (above
 * a locker, on a cabinet, over the tunnel), and some sat a few centimetres
 * clear of whatever was behind or below them with nothing holding them: they
 * read as floating. Once the room has loaded, each sign looks behind and below
 * itself, once, and gets the hardware that matches: stand-offs and a soft
 * shadow if it's on a wall, a pair of flat steel feet if it stands on top of
 * something.
 */
type Mount = { back: number | null; below: number | null };

const probe = new Raycaster();
const origin = new Vector3();
const direction = new Vector3();
const toCentre = new Vector3();
const closest = new Vector3();
const bounds = new Sphere();

/** Whether a mesh is something a sign could be fixed to: drawn, opaque, not a glow or click target. */
function solid(object: Object3D) {
  const mesh = object as Mesh;
  if (!mesh.isMesh) return false;
  for (let o: Object3D | null = object; o; o = o.parent) if (!o.visible) return false;
  const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
  return materials.some(
    (m) => m.visible && m.colorWrite && !(m.transparent && (m.blending === AdditiveBlending || m.opacity < 0.6 || !m.depthWrite)),
  );
}

/** Distance to the first solid surface along a ray from a point in `self`'s frame, or null within `far`. */
function distanceTo(scene: Object3D, self: Object3D, from: [number, number, number], dir: [number, number, number], far: number) {
  origin.set(...from).applyMatrix4(self.matrixWorld);
  direction.set(...dir).transformDirection(self.matrixWorld);
  probe.set(origin, direction);
  probe.far = far;
  const hits: Intersection[] = [];
  scene.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh || !solid(mesh)) return;
    for (let p: Object3D | null = o; p; p = p.parent) if (p === self) return;
    // only meshes whose bounds reach the ray's short span get the per-triangle test
    if (!mesh.geometry.boundingSphere) mesh.geometry.computeBoundingSphere();
    bounds.copy(mesh.geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld);
    const t = MathUtils.clamp(toCentre.subVectors(bounds.center, origin).dot(direction), 0, far);
    if (closest.copy(origin).addScaledVector(direction, t).distanceTo(bounds.center) > bounds.radius) return;
    mesh.raycast(probe, hits);
  });
  let best: number | null = null;
  for (const h of hits) if (h.distance <= far && (best === null || h.distance < best)) best = h.distance;
  return best;
}

function useMount(group: React.RefObject<Group | null>, width: number, height: number) {
  const scene = useThree((s) => s.scene);
  const roomReady = useRoomReady();
  const [mount, setMount] = useState<Mount | null>(null);
  useEffect(() => {
    if (!roomReady) return;
    const look = () => {
      const g = group.current;
      if (!g) return false;
      g.updateWorldMatrix(true, false);
      const back = distanceTo(scene, g, [0, 0, BACK_Z], [0, 0, -1], 0.15);
      // from under both ends of the plaque, where the feet would go
      const feet = [-1, 1].map((side) => distanceTo(scene, g, [side * width * 0.32, -height / 2, -0.004], [0, -1, 0], 0.3));
      const below = feet.every((d) => d !== null) ? Math.max(...(feet as number[])) : null;
      if (back === null && below === null) return false;
      setMount({ back, below });
      return true;
    };
    // After the room's models have had a moment to arrive; once more later
    // for a slow one (the furniture loads on its own, after the room).
    const timers = [
      setTimeout(() => {
        if (!look()) timers.push(setTimeout(look, 5000));
      }, 1500),
    ];
    return () => timers.forEach(clearTimeout);
  }, [roomReady, scene, group, width, height]);
  return mount;
}

// One steel for every fixing, shared by all the signs.
const fixingSteel = new MeshStandardMaterial({ color: "#4b525d", metalness: 0.8, roughness: 0.45, envMapIntensity: 1.4 });
// How far a wall sign's shadow spreads past its edges.
const SHADOW_SPREAD = 0.07;

/** A plaque's soft shadow on the wall: dark where the plaque covers it, fading out past its edges. */
function shadowMaterial(width: number, height: number) {
  const w = width + 2 * SHADOW_SPREAD;
  const h = height + 2 * SHADOW_SPREAD;
  const canvas = document.createElement("canvas");
  canvas.width = 128;
  canvas.height = Math.max(16, Math.round((128 * h) / w));
  const ctx = canvas.getContext("2d")!;
  const k = canvas.width / w; // pixels per metre
  ctx.fillStyle = "#000";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.filter = `blur(${Math.round(SHADOW_SPREAD * k * 0.45)}px)`;
  ctx.fillStyle = "#fff";
  const inset = SHADOW_SPREAD * k * 0.6;
  ctx.fillRect(inset, inset, canvas.width - 2 * inset, canvas.height - 2 * inset);
  return new MeshBasicMaterial({ color: "#000", alphaMap: new CanvasTexture(canvas), transparent: true, opacity: 0.55, depthWrite: false });
}

/** The fixings for one sign, as a single mesh (and its shadow, if it's on a wall). */
function Fixings({ mount, width, height }: { mount: Mount; width: number; height: number }) {
  const parts = useMemo(() => {
    const pieces: BufferGeometry[] = [];
    let shadow: BufferGeometry | null = null;
    if (mount.back !== null) {
      // On a wall: a steel stand-off barrel near each corner, spanning the gap
      // to the wall (seen from the side), and the plaque's shadow on the wall.
      const gap = mount.back;
      for (const x of [-1, 1]) {
        for (const y of [-1, 1]) {
          const barrel = new CylinderGeometry(0.012, 0.012, gap + 0.004, 12);
          barrel.rotateX(Math.PI / 2);
          barrel.translate(x * (width / 2 - 0.08), y * (height / 2 - 0.05), BACK_Z - gap / 2);
          pieces.push(barrel);
        }
      }
      shadow = new PlaneGeometry(width + 2 * SHADOW_SPREAD, height + 2 * SHADOW_SPREAD);
      // lit from above, so it falls a little below the plaque
      shadow.translate(0, -0.035, BACK_Z - gap + 0.0015);
    } else if (mount.below !== null && mount.below > 0.015) {
      // On top of something: two flat steel feet down to it, each on a small
      // base plate. Flat strips rather than thin rods, which flickered as
      // broken lines from across the room.
      const drop = mount.below;
      for (const x of [-1, 1]) {
        const foot = new BoxGeometry(0.06, drop + 0.02, 0.008);
        foot.translate(x * width * 0.32, -height / 2 - drop / 2 + 0.01, -0.004);
        const base = new BoxGeometry(0.085, 0.008, 0.05);
        base.translate(x * width * 0.32, -height / 2 - drop + 0.004, 0.006);
        pieces.push(foot, base);
      }
    }
    const steel = pieces.length ? mergeGeometries(pieces, false) : null;
    pieces.forEach((p) => p.dispose());
    return { steel, shadow, shade: shadow ? shadowMaterial(width, height) : null };
  }, [mount, width, height]);
  useEffect(
    () => () => {
      parts.steel?.dispose();
      parts.shadow?.dispose();
      parts.shade?.alphaMap?.dispose();
      parts.shade?.dispose();
    },
    [parts],
  );
  return (
    <>
      {parts.steel && <mesh geometry={parts.steel} material={fixingSteel} />}
      {parts.shadow && parts.shade && <mesh geometry={parts.shadow} material={parts.shade} raycast={() => null} />}
    </>
  );
}

/**
 * Wayfinding signage in the room's own style: a navy plate with a thin brass
 * edge and white lettering. Used to label what each object opens, so the
 * labels live in the room rather than floating over it.
 */
export function Sign({
  text,
  width: nominalWidth,
  height: nominalHeight = 0.16,
  position,
  rotation = [0, 0, 0],
  glow = 0.25,
  primary = false,
}: {
  text: string;
  width: number;
  height?: number;
  position: [number, number, number];
  rotation?: [number, number, number];
  /** How much the lettering glows, so it stays readable from across the room. */
  glow?: number;
  /** The two main stations (About me, Projects) get a thin gold keyline inside the plate. */
  primary?: boolean;
}) {
  const width = nominalWidth * SIGN_SCALE;
  const height = nominalHeight * SIGN_SCALE;
  // grown upwards from where its bottom edge was, so it doesn't crowd what's below
  const at: [number, number, number] = [position[0], position[1] + (height - nominalHeight) / 2, position[2]];
  // The canvas covers only the Face: the edge and the gold frame are geometry now.
  const faceW = width - FACE_INSET;
  const faceH = height - FACE_INSET;
  const H = 128;
  const W = Math.round((H * faceW) / faceH);
  // lettering keeps the size it had when the canvas covered the whole plate
  const k = height / faceH;
  const tex = useCanvasTexture(
    W,
    H,
    (ctx, w, h) => {
      // dark gunmetal, like an engraved metal plate (navy enamel read as game UI)
      ctx.fillStyle = "#1b212b";
      ctx.fillRect(0, 0, w, h);
      if (primary) {
        ctx.strokeStyle = "#c9a45c";
        ctx.lineWidth = h * 0.035;
        const m = h * 0.09;
        ctx.strokeRect(m, m, w - 2 * m, h - 2 * m);
      }
      ctx.fillStyle = C.lily;
      const size = h * 0.5 * k;
      ctx.font = face("sign", size);
      ctx.letterSpacing = `${Math.round(size * (TYPE.sign.tracking ?? 0.28))}px`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(text, w / 2 + h * 0.07 * k, h / 2 + h * 0.03 * k);
    },
    undefined,
    3,
  );
  const ref = useRef<Group>(null);
  const mount = useMount(ref, width, height);
  return (
    <group ref={ref} position={at} rotation={rotation}>
      <Optional>
        <SignModel width={width} height={height} tex={tex} glow={glow} />
      </Optional>
      {mount && <Fixings mount={mount} width={width} height={height} />}
    </group>
  );
}
