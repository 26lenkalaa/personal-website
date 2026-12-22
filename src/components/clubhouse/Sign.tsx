"use client";

import { Color, MeshBasicMaterial, MeshStandardMaterial, type BufferGeometry, type Texture } from "three";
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
  return (
    <group position={at} rotation={rotation}>
      <Optional>
        <SignModel width={width} height={height} tex={tex} glow={glow} />
      </Optional>
    </group>
  );
}
