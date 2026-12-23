"use client";

import { useMemo } from "react";
import { CanvasTexture, Color, Group, MeshPhysicalMaterial, NoColorSpace, RepeatWrapping, SRGBColorSpace, Vector2, type Material, type Mesh, type MeshStandardMaterial, type Object3D } from "three";
import { assetUrl } from "@/lib/assets";
import { isSoftwareRenderer } from "@/lib/renderTier";
import { useGLB } from "./loaders";
import { mergeByMaterial } from "./useModel";
import { Optional } from "./Optional";
import { rng } from "./helpers";

/** The boot families, modelled in Blender (blender/agent-props/boots/boots.py). */
export type BootKind = "speed" | "control" | "classic";

export type BootStyle = {
  upper: string;
  accent: string;
  sole: string;
  pose: "neat" | "angled" | "tipped" | "apart";
  /** worn in: mud caked on the soles and studs, the upper dulled */
  mud?: boolean;
  /** which boot: speed (sock collar, bladed studs), control (grip fins), classic (stitched leather) */
  kind?: BootKind;
  /** how the upper is painted: one colour, a heel-to-toe fade, a speckle, or a split toe */
  pattern?: "solid" | "fade" | "fade3" | "speckle" | "split" | "stripes" | "zigzag" | "geo" | "marble" | "splatter";
  /** a third colour, for three-colour fades and graphics */
  upper3?: string;
  /** the second colour of a fade, speckle or split */
  upper2?: string;
  /** the collar or padded rim, when it differs from the upper */
  collar?: string;
  /** the laces, when they differ from the accent */
  laces?: string;
  /** studs, when they differ from the soleplate */
  studs?: string;
  /** a metallic, chrome-like upper */
  metallic?: boolean;
  /** a knitted upper: ribbed yarn with a heathered tone and a soft cloth sheen, not smooth plastic */
  knit?: boolean;
};

const MUD = new Color("#4a3b2b");

type Colourway = Omit<BootStyle, "pose" | "kind" | "mud">;
/**
 * Original colourways, as loud as real boot launches. No red (the room's
 * palette rule); everything else is fair game on boots.
 */
export const COLOURWAYS = {
  // navy fading to gold: mine
  clubhouse: { pattern: "fade", upper: "#132257", upper2: "#c9a55a", collar: "#0c1636", accent: "#c9a55a", sole: "#c9a55a", studs: "#f2f3f5", laces: "#f2f3f5" },
  // Lime through green to navy at the heel, in knit. It was highlighter
  // yellow-green with a matching sole, the one neon thing in the room (Muse,
  // twice): now a mossier lime and an emerald, still the loud pair, on a
  // pale sole, so it sits under the bench with the others.
  voltSurge: { knit: true, pattern: "fade3", upper: "#5f7f26", upper2: "#165c44", upper3: "#0b1022", collar: "#0b1022", accent: "#0b1022", sole: "#d9dcc8", studs: "#0b1022", laces: "#0b1022" },
  // Raspberry fading to plum at the heel, a knitted upper on an off-white
  // soleplate, with raspberry studs and a navy knit collar. It was candy pink
  // all over (collar, sole and studs too), which from the room read as a pair
  // of slippers; then berry pink in smooth plastic, which up close was still
  // bright and flat. Now a dustier raspberry, so it sits in the warm, low-key
  // room, in knit with a heathered tone and a sheen.
  pinkShock: { knit: true, pattern: "fade", upper: "#8a3b6b", upper2: "#4a1c3c", collar: "#151b30", accent: "#e8e2d8", sole: "#e8e2d8", studs: "#7a3358", laces: "#ebe5db" },
  chromeStrike: { metallic: true, pattern: "zigzag", upper: "#c7ccd3", upper2: "#0d0f14", upper3: "#c9a55a", collar: "#0d0f14", accent: "#c9a55a", sole: "#0d0f14", studs: "#c9a55a", laces: "#c9a55a" },
  midnightShard: { pattern: "geo", upper: "#0c1636", upper2: "#3b5bdb", upper3: "#c9a55a", collar: "#0c1636", accent: "#c9a55a", sole: "#0c1636", studs: "#c9a55a", laces: "#f2f3f5" },
  tealStorm: { pattern: "stripes", upper: "#0f8f8a", upper2: "#0a3c4a", upper3: "#e6fffb", collar: "#0a3c4a", accent: "#e6fffb", sole: "#e6fffb", laces: "#e6fffb" },
  sunsetAmber: { pattern: "fade3", upper: "#ffb020", upper2: "#ff7a1a", upper3: "#5b2a86", collar: "#5b2a86", accent: "#fff1c9", sole: "#ffb020", laces: "#5b2a86" },
  ultraviolet: { pattern: "splatter", upper: "#3a1e78", upper2: "#b28dff", upper3: "#d7ff2e", collar: "#1c0f3d", accent: "#d7ff2e", sole: "#1c0f3d", studs: "#d7ff2e", laces: "#d7ff2e" },
  marbleWhite: { pattern: "marble", upper: "#f4f3ef", upper2: "#8d939c", upper3: "#c9a55a", collar: "#f4f3ef", accent: "#c9a55a", sole: "#c9a55a", laces: "#132257" },
  blackGold: { upper: "#121316", upper2: "#c9a55a", accent: "#c9a55a", sole: "#121316", studs: "#c9a55a", laces: "#121316", collar: "#121316" },
  skyline: { pattern: "fade", upper: "#e9f2ff", upper2: "#4aa3ff", collar: "#132257", accent: "#132257", sole: "#e9f2ff", laces: "#132257" },
  iceSplit: { pattern: "split", upper: "#eaf6ff", upper2: "#7fe3ff", collar: "#0d2a4a", accent: "#0d2a4a", sole: "#7fe3ff", laces: "#0d2a4a" },
  heritageBlack: { upper: "#121316", upper2: "#f4f4f2", accent: "#f4f4f2", laces: "#f4f4f2", sole: "#121316", collar: "#121316" },
  tanLeather: { upper: "#8a5a34", upper2: "#e9e6df", accent: "#e9e6df", laces: "#e9e6df", sole: "#2a1d12" },
} satisfies Record<string, Colourway>;
const LEGACY = assetUrl("/models/cleat.glb");
// The room's boots are a few centimetres on screen, and there are about
// twenty-six of them: lighter copies of the three models (blender/boot_lod.py,
// same parts and UVs, about half the triangles) keep that from adding up.
const FILES: Record<BootKind, string> = {
  speed: assetUrl("/models/boot-speed-lite.glb"),
  control: assetUrl("/models/boot-control-lite.glb"),
  classic: assetUrl("/models/boot-classic-lite.glb"),
};

/**
 * One football boot, recoloured per player. The newer models (kind) have an
 * unwrapped upper that gets a painted colourway; the old simple model is kept
 * for boots without a kind. Toe faces +z, studs on the floor.
 */
export function Boot({ style }: { style: BootStyle }) {
  return (
    <Optional>
      <BootModel style={style} />
    </Optional>
  );
}

const painted = new Map<string, CanvasTexture>();
/** The upper's colourway, painted across its unwrap (u from heel to toe). Shared between boots that match. */
function upperTexture(style: BootStyle) {
  const key = [style.pattern, style.upper, style.upper2, style.upper3, style.metallic, style.mud, style.knit].join("|");
  let tex = painted.get(key);
  if (!tex) {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    const a = style.upper;
    const b = style.upper2 ?? style.upper;
    if (style.pattern === "fade") {
      const g = ctx.createLinearGradient(0, 0, 512, 0);
      g.addColorStop(0, b);
      g.addColorStop(0.35, b);
      g.addColorStop(0.75, a);
      g.addColorStop(1, a);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 256);
    } else if (style.pattern === "split") {
      ctx.fillStyle = b;
      ctx.fillRect(0, 0, 512, 256);
      ctx.fillStyle = a;
      ctx.beginPath();
      ctx.moveTo(250, 0);
      ctx.bezierCurveTo(300, 90, 230, 170, 300, 256);
      ctx.lineTo(512, 256);
      ctx.lineTo(512, 0);
      ctx.fill();
    } else {
      ctx.fillStyle = a;
      ctx.fillRect(0, 0, 512, 256);
    }
    const c3 = style.upper3 ?? b;
    if (style.pattern === "fade3") {
      // heel to toe through three colours, like a statement-launch boot
      const g = ctx.createLinearGradient(0, 0, 512, 0);
      g.addColorStop(0, c3);
      g.addColorStop(0.45, b);
      g.addColorStop(1, a);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 256);
    }
    if (style.pattern === "speckle") {
      const r = rng(31);
      ctx.fillStyle = b;
      for (let i = 0; i < 2200; i++) {
        const s = 1 + r() * 3;
        ctx.fillRect(r() * 512, r() * 256, s, s);
      }
    }
    if (style.pattern === "stripes") {
      // bold diagonal bands raking back from the toe
      ctx.fillStyle = b;
      for (let x = -256; x < 640; x += 92) {
        ctx.beginPath();
        ctx.moveTo(x, 256);
        ctx.lineTo(x + 34, 256);
        ctx.lineTo(x + 34 + 120, 0);
        ctx.lineTo(x + 120, 0);
        ctx.fill();
      }
      ctx.fillStyle = c3;
      for (let x = -220; x < 640; x += 92) ctx.fillRect(x + 160, 0, 3, 256);
    }
    if (style.pattern === "zigzag") {
      // a lightning bolt along the side, heel to toe
      ctx.fillStyle = b;
      ctx.beginPath();
      const pts: [number, number][] = [[0, 150], [130, 110], [190, 160], [320, 80], [370, 130], [512, 60], [512, 100], [380, 170], [330, 120], [200, 200], [140, 150], [0, 190]];
      ctx.moveTo(...pts[0]);
      for (const p of pts.slice(1)) ctx.lineTo(...p);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = c3;
      ctx.lineWidth = 4;
      ctx.stroke();
    }
    if (style.pattern === "geo") {
      // shattered geometric shards in two tones
      const r = rng(77);
      for (let i = 0; i < 70; i++) {
        const x = r() * 560 - 24;
        const y = r() * 280 - 12;
        ctx.fillStyle = i % 3 === 0 ? c3 : b;
        ctx.globalAlpha = 0.35 + r() * 0.5;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + 20 + r() * 60, y + (r() - 0.5) * 50);
        ctx.lineTo(x + (r() - 0.5) * 40, y + 20 + r() * 50);
        ctx.closePath();
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
    if (style.pattern === "marble") {
      // veined marble, like a premium launch edition
      const r = rng(19);
      for (let k = 0; k < 14; k++) {
        ctx.strokeStyle = k % 4 === 0 ? c3 : b;
        ctx.globalAlpha = 0.25 + r() * 0.45;
        ctx.lineWidth = 1 + r() * 4;
        ctx.beginPath();
        let x = -20;
        let y = r() * 256;
        ctx.moveTo(x, y);
        while (x < 540) {
          x += 30 + r() * 40;
          y += (r() - 0.5) * 70;
          ctx.quadraticCurveTo(x - 20, y + (r() - 0.5) * 40, x, y);
        }
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    if (style.pattern === "splatter") {
      // paint flicked across the upper in two colours
      const r = rng(43);
      for (let i = 0; i < 160; i++) {
        ctx.fillStyle = i % 2 ? b : c3;
        const x = r() * 512;
        const y = r() * 256;
        const s = 2 + Math.pow(r(), 3) * 26;
        ctx.beginPath();
        ctx.arc(x, y, s, 0, Math.PI * 2);
        ctx.fill();
        // a few drips trailing off the bigger blots
        if (s > 12) ctx.fillRect(x - 1.5, y, 3, s * (1 + r() * 2));
      }
    }
    // a faint woven texture, so the upper isn't a flat fill
    ctx.fillStyle = "rgba(0,0,0,0.05)";
    for (let y = 0; y < 256; y += 4) ctx.fillRect(0, y, 512, 1);
    if (style.knit) paintKnit(ctx);
    if (style.mud) {
      // mud splashed up from the sole: heavy along the bottom of the upper (the
      // unwrap's v = 0, the canvas's top rows), thinning out higher up
      const r = rng(57);
      const band = ctx.createLinearGradient(0, 0, 0, 120);
      band.addColorStop(0, "rgba(74,56,36,0.85)");
      band.addColorStop(0.35, "rgba(74,56,36,0.45)");
      band.addColorStop(1, "rgba(74,56,36,0)");
      ctx.fillStyle = band;
      ctx.fillRect(0, 0, 512, 120);
      for (let i = 0; i < 420; i++) {
        const y = Math.pow(r(), 2.2) * 200;
        const s = (1 - y / 220) * (3 + r() * 10);
        ctx.fillStyle = `rgba(${60 + r() * 25},${44 + r() * 18},${28 + r() * 12},${0.5 + r() * 0.4})`;
        ctx.beginPath();
        ctx.ellipse(r() * 512, y, s, s * (0.5 + r() * 0.6), r() * Math.PI, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    if (style.metallic) {
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, "rgba(255,255,255,0.25)");
      g.addColorStop(0.5, "rgba(255,255,255,0)");
      g.addColorStop(1, "rgba(0,0,0,0.15)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 256);
    }
    tex = new CanvasTexture(c);
    tex.colorSpace = SRGBColorSpace;
    tex.flipY = false; // glTF UVs
    tex.anisotropy = 8;
    painted.set(key, tex);
  }
  return tex;
}

/**
 * What a knitted upper looks like from a few metres: not the stitches (a few
 * millimetres, less than a pixel from the room) but what they add up to.
 * Painted over the colourway (u heel to toe, v up from the sole, which is the
 * canvas's top edge): the yarn's heathered flecks, ribs raking back from the
 * toe, a denser strike zone over the forefoot, a deeper tone where the upper
 * meets the soleplate and a lighter one along the top line, where light falls.
 */
function paintKnit(ctx: CanvasRenderingContext2D) {
  const r = rng(91);
  // heathered yarn: fine light and dark flecks
  for (let i = 0; i < 6000; i++) {
    const light = r() < 0.45;
    ctx.fillStyle = light ? `rgba(250,244,240,${0.06 + r() * 0.08})` : `rgba(18,12,20,${0.08 + r() * 0.1})`; // (neutral: any yarn colour)
    ctx.fillRect(r() * 512, r() * 256, 1 + r() * 2.5, 1 + r());
  }
  // ribs raking back from the toe, about 8 mm apart
  for (let x = -270; x < 560; x += 15) {
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(16,10,16,0.13)";
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 150, 256);
    ctx.stroke();
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(250,244,240,0.08)";
    ctx.beginPath();
    ctx.moveTo(x + 7, 0);
    ctx.lineTo(x + 157, 256);
    ctx.stroke();
  }
  // the strike zone over the forefoot: a tighter, darker knit in a soft-edged panel
  const zone = ctx.createRadialGradient(370, 120, 10, 370, 120, 120);
  zone.addColorStop(0, "rgba(20,12,20,0.2)");
  zone.addColorStop(1, "rgba(20,12,20,0)");
  ctx.fillStyle = zone;
  ctx.fillRect(220, 0, 292, 256);
  // deeper where the upper meets the sole, lighter along the top line
  const tone = ctx.createLinearGradient(0, 0, 0, 256);
  tone.addColorStop(0, "rgba(16,10,16,0.45)");
  tone.addColorStop(0.25, "rgba(16,10,16,0)");
  tone.addColorStop(0.65, "rgba(250,244,240,0)");
  tone.addColorStop(1, "rgba(250,244,240,0.12)");
  ctx.fillStyle = tone;
  ctx.fillRect(0, 0, 512, 256);
}

let knitRelief: CanvasTexture | null = null;
/**
 * The knit's relief up close, as a small tiling normal map: columns of
 * V-shaped stitches about 3 mm across. Only with a GPU (see knitUpper).
 */
function getKnitRelief() {
  if (knitRelief) return knitRelief;
  const N = 64;
  const cells = 4; // stitches across (and down) the tile
  const leg = (fx: number, fy: number, x0: number) => {
    // distance from the stitch's leg, a line from (x0, 1) at the top to (0.5, 0) at the bottom
    const dx = 0.5 - x0;
    const t = Math.min(1, Math.max(0, 1 - fy));
    const px = x0 + dx * t;
    const d = Math.hypot(fx - px, (fy - (1 - t)) * 0.6);
    return Math.max(0, 1 - (d * d) / 0.045);
  };
  const height = (x: number, y: number) => {
    const fx = ((x / N) * cells) % 1;
    const fy = ((y / N) * cells) % 1;
    return Math.max(leg(fx, fy, 0.08), leg(fx, fy, 0.92));
  };
  const c = document.createElement("canvas");
  c.width = c.height = N;
  const ctx = c.getContext("2d")!;
  const img = ctx.createImageData(N, N);
  const wrap = (v: number) => (v + N) % N;
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const dx = height(wrap(x + 1), y) - height(wrap(x - 1), y);
      const dy = height(x, wrap(y + 1)) - height(x, wrap(y - 1));
      const len = Math.hypot(dx, dy, 1);
      const i = (y * N + x) * 4;
      img.data[i] = ((-dx / len) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((dy / len) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / len) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  ctx.putImageData(img, 0, 0);
  knitRelief = new CanvasTexture(c);
  knitRelief.colorSpace = NoColorSpace;
  knitRelief.wrapS = knitRelief.wrapT = RepeatWrapping;
  knitRelief.flipY = false;
  // the upper's unwrap spans about 0.28 x 0.1 m: stitches about 3 mm apart
  knitRelief.repeat.set(0.28 / (0.003 * cells), 0.1 / (0.003 * cells));
  knitRelief.anisotropy = 8;
  return knitRelief;
}

/**
 * A knitted upper's material: matte yarn (rougher than the moulded boots) with
 * a soft sheen where it turns from the light, and its stitches' relief. The
 * sheen and relief only with a GPU: in software it's plain, as every surface
 * there is (Scene.tsx), and the painted knit carries the texture. (The relief
 * needs the part's unwrap: the collar has none, so it gets the sheen alone.)
 */
function knitUpper(src: MeshStandardMaterial, relief: boolean, yarn: string) {
  const base = { name: src.name, color: src.color.clone(), map: src.map, side: src.side, roughness: 0.72, metalness: 0 };
  if (isSoftwareRenderer()) {
    const plain = src.clone();
    plain.roughness = base.roughness;
    return plain;
  }
  return new MeshPhysicalMaterial({
    ...base,
    ...(relief ? { normalMap: getKnitRelief(), normalScale: new Vector2(0.35, 0.35) } : {}),
    // the yarn's own colour, lifted: the upper's (whose colour is in its map,
    // so it's passed in), the collar's from its material
    sheen: 0.45,
    sheenRoughness: 0.5,
    sheenColor: src.map ? new Color(yarn).lerp(new Color(1, 1, 1), 0.25) : src.color.clone().multiplyScalar(2.2),
  });
}

/** A boot from its model, recoloured: a clone of `scene` with this style's materials (parts not yet merged). */
function buildBoot(scene: Object3D, style: BootStyle) {
  const o = scene.clone(true);
  const upper2 = style.upper2 ?? style.upper;
  const colour: Record<string, string> = style.kind
    ? {
        Upper: "#ffffff",
        Collar: style.collar ?? style.upper,
        Tongue: style.upper,
        Laces: style.laces ?? style.accent,
        Soleplate: style.sole,
        Studs: style.studs ?? style.sole,
        Heel: upper2,
        Grip: upper2,
        Accent: style.accent,
        // the sockliner inside, and contrast stitching in the lace colour
        Lining: "#e9e6df",
        Stitching: style.laces ?? style.accent,
      }
    : { Upper: style.upper, Sole: style.sole, Accent: style.accent };
  const copies = new Map<Material, MeshStandardMaterial>();
  o.traverse((m: Object3D) => {
    const mesh = m as Mesh;
    if (!mesh.isMesh) return;
    const source = mesh.material as MeshStandardMaterial;
    let mat = copies.get(source);
    if (!mat) {
      mat = source.clone();
      if (colour[mat.name]) mat.color.set(colour[mat.name]);
      if (style.kind && mat.name === "Upper") {
        mat.map = upperTexture(style);
        if (style.metallic) {
          mat.metalness = 0.65;
          mat.roughness = 0.3;
        }
      }
      // the knit collar's yarn too, so the sock and the upper read as one knitted piece
      if (style.knit && (mat.name === "Upper" || mat.name === "Collar")) mat = knitUpper(mat, !!mesh.geometry.attributes.uv, style.upper);
      if (style.mud) {
        if (mat.name === "Sole" || mat.name === "Soleplate" || mat.name === "Studs") mat.color.lerp(MUD, 0.9);
        if (mat.name === "Heel" || mat.name === "Collar") mat.color.lerp(MUD, 0.25);
        if (!style.kind && (mat.name === "Upper" || mat.name === "Accent")) mat.color.lerp(MUD, 0.18).multiplyScalar(0.85);
        mat.roughness = Math.min(1, mat.roughness + 0.3);
      }
      copies.set(source, mat);
    }
    mesh.material = mat;
    mesh.castShadow = true;
  });
  // the models' toes point to -z and their studs sit just below the origin
  o.rotation.y = Math.PI;
  o.position.y = 0.0085;
  return o;
}

function BootModel({ style }: { style: BootStyle }) {
  const { scene } = useGLB(style.kind ? FILES[style.kind] : LEGACY);
  // one draw per material, not one per stud
  const object = useMemo(() => mergeByMaterial(buildBoot(scene, style)), [scene, style]);
  return <primitive object={object} />;
}

/** One boot of a set: where it stands (its studs on y) and which way its toe turns from +z. */
export type PlacedBoot = { style: BootStyle; at: [number, number, number]; turn: number };

/**
 * A rack of boots drawn as one: every boot is placed, then parts that draw
 * alike (across boots too, such as a pair's two uppers) are merged, so a pair
 * costs the draws of one boot. For boots that never move.
 */
export function BootSet({ boots }: { boots: PlacedBoot[] }) {
  return (
    <Optional>
      <BootSetModel boots={boots} />
    </Optional>
  );
}

function BootSetModel({ boots }: { boots: PlacedBoot[] }) {
  const speed = useGLB(FILES.speed).scene;
  const control = useGLB(FILES.control).scene;
  const classic = useGLB(FILES.classic).scene;
  // the old model only if a boot here needs it (none does now): a 50 KB download otherwise wasted
  const legacy = useGLB(boots.some((b) => !b.style.kind) ? LEGACY : FILES.speed).scene;
  const object = useMemo(() => {
    const scenes: Record<BootKind | "legacy", Object3D> = { speed, control, classic, legacy };
    const root = new Group();
    for (const b of boots) {
      const spot = new Group();
      spot.position.set(...b.at);
      spot.rotation.y = b.turn;
      spot.add(buildBoot(scenes[b.style.kind ?? "legacy"], b.style));
      root.add(spot);
    }
    mergeByMaterial(root);
    // drop the groups the merge emptied
    const prune = (o: Object3D) => {
      for (const c of [...o.children]) prune(c);
      if (o !== root && !o.children.length && !(o as Mesh).isMesh) o.removeFromParent();
    };
    prune(root);
    return root;
  }, [boots, speed, control, classic, legacy]);
  return <primitive object={object} />;
}

for (const file of Object.values(FILES)) useGLB.preload(file);
