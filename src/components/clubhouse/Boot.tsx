"use client";

import { useMemo } from "react";
import { CanvasTexture, Color, SRGBColorSpace, type Material, type Mesh, type MeshStandardMaterial, type Object3D } from "three";
import { assetUrl } from "@/lib/assets";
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
  pattern?: "solid" | "fade" | "speckle" | "split";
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
};

const MUD = new Color("#4a3b2b");
const LEGACY = assetUrl("/models/cleat.glb");
const FILES: Record<BootKind, string> = {
  speed: assetUrl("/models/boot-speed.glb"),
  control: assetUrl("/models/boot-control.glb"),
  classic: assetUrl("/models/boot-classic.glb"),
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
  const key = [style.pattern, style.upper, style.upper2, style.metallic].join("|");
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
    if (style.pattern === "speckle") {
      const r = rng(31);
      ctx.fillStyle = b;
      for (let i = 0; i < 2200; i++) {
        const s = 1 + r() * 3;
        ctx.fillRect(r() * 512, r() * 256, s, s);
      }
    }
    // a faint woven texture, so the upper isn't a flat fill
    ctx.fillStyle = "rgba(0,0,0,0.05)";
    for (let y = 0; y < 256; y += 4) ctx.fillRect(0, y, 512, 1);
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

function BootModel({ style }: { style: BootStyle }) {
  const { scene } = useGLB(style.kind ? FILES[style.kind] : LEGACY);
  const object = useMemo(() => {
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
        if (style.mud) {
          if (mat.name === "Sole" || mat.name === "Soleplate" || mat.name === "Studs") mat.color.lerp(MUD, 0.75);
          if (mat.name === "Upper" || mat.name === "Accent") mat.color.lerp(MUD, 0.18).multiplyScalar(0.85);
          mat.roughness = Math.min(1, mat.roughness + 0.3);
        }
        copies.set(source, mat);
      }
      mesh.material = mat;
      mesh.castShadow = true;
    });
    // one draw per material, not one per stud
    return mergeByMaterial(o);
  }, [scene, style]);
  // the models' toes point to -z and their studs sit just below the origin
  return <primitive object={object} rotation-y={Math.PI} position-y={0.0085} />;
}

useGLB.preload(LEGACY);
