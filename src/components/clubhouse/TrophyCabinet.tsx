"use client";

import { usePath } from "@/lib/usePath";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, BufferAttribute, CanvasTexture, Color, Mesh, MeshBasicMaterial, MeshStandardMaterial, NoColorSpace, SRGBColorSpace, Vector2, type BufferGeometry, type Group, type Object3D } from "three";
import { isSoftwareRenderer } from "@/lib/renderTier";
import { projects } from "@/content/projects";
import { useGLB } from "./loaders";
import { springOut, prefersReducedMotion, C, smooth, useCanvasTexture, useEased, useIsAt, display } from "./helpers";
import { surfaceMaterial, useMetalEnvironment, useSurface, type Surface } from "./surfaces";
import { preloadModel, useModel } from "./useModel";
import { Hotspot } from "./Hotspot";
import { Sign } from "./Sign";
import { ROOM } from "./Room";
import { assetUrl } from "@/lib/assets";
import { Optional } from "./Optional";

const W = 1.5;
const H = 2.2;
const D = 0.5;
// All the trophies stand in one evenly spaced row on a single shelf.
const SHELF_Y = 1.2;
// Spacing (and size) shrink to fit when more projects are added, so a fifth or
// sixth trophy still fits on the shelf without crowding.
const SPACING = Math.min(0.32, (W - 0.2) / projects.length);
const SIZE = 0.9 * Math.min(1, SPACING / 0.32);
const slotX = (i: number) => (i - (projects.length - 1) / 2) * SPACING;
const SLOTS = projects.map((_, i) => slotX(i));
// For see-through or decorative parts that shouldn't catch clicks.
const noHit = () => null;

export const CABINET_X = 3.75;

/** A lathed trophy cup. Gold with two handles by default; the League Cup in King's locker is silver with three. */
export function Cup({ scale = 1, color = C.gold, handles = 2 }: { scale?: number; color?: string; handles?: number }) {
  const profile = useMemo(
    () =>
      [
        [0, 0], [0.075, 0], [0.075, 0.035], [0.05, 0.045], [0.05, 0.065],
        [0.016, 0.085], [0.014, 0.17], [0.03, 0.19], [0.085, 0.24],
        [0.1, 0.33], [0.094, 0.335], [0.02, 0.3], [0, 0.3],
      ].map(([x, y]) => new Vector2(x, y)),
    [],
  );
  return (
    <group scale={scale}>
      <mesh castShadow>
        <latheGeometry args={[profile, 40]} />
        <meshStandardMaterial color={color} metalness={1} roughness={0.32} envMapIntensity={2.2} />
      </mesh>
      {Array.from({ length: handles }, (_, i) => {
        const a = (i / handles) * Math.PI * 2;
        return (
          <group key={i} rotation-y={a}>
            <mesh position={[0.1, 0.27, 0]} rotation-z={-0.25}>
              <torusGeometry args={[0.04, 0.008, 8, 20, Math.PI]} />
              <meshStandardMaterial color={color} metalness={1} roughness={0.32} envMapIntensity={2.2} />
            </mesh>
          </group>
        );
      })}
      <mesh position={[0, -0.02, 0]}>
        <boxGeometry args={[0.17, 0.04, 0.17]} />
        <meshStandardMaterial color={C.navyDeep} roughness={0.4} />
      </mesh>
    </group>
  );
}

// Each project its own trophy, modelled in Blender (blender/agent-cups/project_trophies.py),
// with the project's name printed on the brass plaque at its foot.
const TROPHY_FILES: Record<string, string> = {
  tabet: assetUrl("/models/trophy-tabet.glb"),
  watertracker: assetUrl("/models/trophy-watertracker.glb"),
  "cvc-spectrum-analysis": assetUrl("/models/trophy-cvc.glb"),
  "abhis-clubhouse": assetUrl("/models/trophy-clubhouse.glb"),
};
const CUP_FILE = assetUrl("/models/cabinet-cup.glb");

// The CVC shield's silver face (blender/agent-cups/project_trophies.py, build_cvc):
// a heater shield W x H with its point at s = 0, tilted back about x and set
// into its stand at (y, z), in Blender's axes. Its spectrum is cut into the
// metal from s 0.10 to 0.24, between a double rule at 0.262 and the point.
const SHIELD = { w: 0.176, h: 0.296, tilt: (13 * Math.PI) / 180, y: -0.012, z: 0.049 };
const SHIELD_SLUG = "cvc-spectrum-analysis";

/**
 * Lays the shield face's texture coordinates flat across it (u across, v from
 * the point up), from the build's own placement, since the model has none.
 */
function flattenShield(geometry: BufferGeometry) {
  if (geometry.attributes.uv) return;
  const pos = geometry.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  const c = Math.cos(SHIELD.tilt);
  const sn = Math.sin(SHIELD.tilt);
  for (let i = 0; i < pos.count; i++) {
    // three's (x, y, z) is Blender's (x, z, -y); undo the stand's offset, then the tilt
    const by = -pos.getZ(i) - SHIELD.y;
    const bz = pos.getY(i) - SHIELD.z;
    uv[2 * i] = pos.getX(i) / SHIELD.w + 0.5;
    uv[2 * i + 1] = (by * sn + bz * c) / SHIELD.h;
  }
  geometry.setAttribute("uv", new BufferAttribute(uv, 2));
}

/** Three reeds fanning out, the club's emblem (the motto's thinking reed), as engraved strokes. */
function engraveReeds(ctx: CanvasRenderingContext2D, x: number, y: number, size: number) {
  ctx.save();
  ctx.translate(x, y + size / 2);
  ctx.lineCap = "round";
  for (const [lean, tall] of [[-1, 0.84], [0, 1], [1, 0.84]] as const) {
    // from a shared root, each stem bowing out and ending in a long leaf-shaped head
    const tipX = lean * size * 0.55;
    const tipY = -size * tall;
    ctx.lineWidth = size * 0.075;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(lean * size * 0.08, -size * 0.45, tipX * 0.82, tipY * 0.7);
    ctx.stroke();
    ctx.save();
    ctx.translate(tipX * 0.9, tipY * 0.83);
    ctx.rotate(Math.atan2(tipX * 0.18, -tipY * 0.3));
    ctx.beginPath();
    ctx.ellipse(0, 0, size * 0.08, size * 0.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/**
 * The shield's engraving: the club's reeds in the arch over the cut spectrum,
 * and the project's name under it, filled dark as engraved silverware is, with
 * its year when the project has one. White leaves the polished silver as it is.
 * The same drawing is its metal map (the fill is lacquer, not metal), and its
 * edges give the cuts' walls (cutNormals).
 */
function useShieldEngraving(slug: string) {
  return useMemo(() => {
    if (slug !== SHIELD_SLUG) return null;
    const project = projects.find((p) => p.slug === slug);
    // pixels per metre, and the canvas's size (its y runs down from the shield's top)
    const k = isSoftwareRenderer() ? 1500 : 3000;
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(SHIELD.w * k);
    canvas.height = Math.round(SHIELD.h * k);
    const ctx = canvas.getContext("2d")!;
    const X = (x: number) => canvas.width / 2 + x * k;
    const Y = (s: number) => (SHIELD.h - s) * k;
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const ink = "#22252c";
    ctx.fillStyle = ink;
    ctx.strokeStyle = ink;
    const vars = getComputedStyle(document.documentElement);
    const serifFont = vars.getPropertyValue("--font-cormorant").trim() || "Georgia, serif";
    const label = vars.getPropertyValue("--font-barlow").trim() || "Helvetica, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "alphabetic";
    // the reeds in the arch, over the double rule
    engraveReeds(ctx, X(0), Y(0.2815), 0.02 * k);
    // the name under the spectrum's ticks: what it measured, then the tool, large
    const [first, ...rest] = (project?.title ?? "").split(" ");
    const small = rest.join(" ").toUpperCase();
    if (small) {
      ctx.font = `700 ${0.0105 * k}px ${label}`;
      ctx.letterSpacing = `${0.0016 * k}px`;
      ctx.fillText(small, X(0.0008), Y(0.084), 0.13 * k);
    }
    ctx.font = `700 ${0.037 * k}px ${serifFont}`;
    ctx.letterSpacing = `${0.003 * k}px`;
    ctx.fillText(first.toUpperCase(), X(0.0015), Y(0.049), 0.1 * k);
    ctx.letterSpacing = "0px";
    // under it the year, or a short rule with a diamond in it
    if (project?.year) {
      ctx.font = `700 ${0.009 * k}px ${label}`;
      ctx.fillText(project.year, X(0), Y(0.031));
    } else {
      ctx.lineWidth = 0.0011 * k;
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(X(side * 0.005), Y(0.035));
        ctx.lineTo(X(side * 0.02), Y(0.035));
        ctx.stroke();
      }
      ctx.beginPath();
      ctx.moveTo(X(0), Y(0.035) - 0.003 * k);
      ctx.lineTo(X(0.003), Y(0.035));
      ctx.lineTo(X(0), Y(0.035) + 0.003 * k);
      ctx.lineTo(X(-0.003), Y(0.035));
      ctx.closePath();
      ctx.fill();
    }
    const map = new CanvasTexture(canvas);
    map.colorSpace = SRGBColorSpace;
    map.anisotropy = 16;
    return { map, normalMap: cutNormals(canvas, k) };
  }, [slug]);
}

/**
 * A normal map for the engraving: the lettering's edges, softened by about
 * half a millimetre, read as the walls of a shallow cut. (A bump map does this
 * from screen-space slopes, which grow as the shield shrinks on screen: from
 * across the room every letter sparkled at its edges. A normal map's mip
 * levels average out instead.)
 */
function cutNormals(engraving: HTMLCanvasElement, k: number) {
  const { width: w, height: h } = engraving;
  const soft = document.createElement("canvas");
  soft.width = w;
  soft.height = h;
  const sctx = soft.getContext("2d", { willReadFrequently: true })!;
  sctx.filter = `blur(${Math.max(1, 0.0005 * k)}px)`;
  sctx.drawImage(engraving, 0, 0);
  const height = sctx.getImageData(0, 0, w, h).data;
  const out = sctx.createImageData(w, h);
  const at = (x: number, y: number) => height[4 * (Math.min(h - 1, Math.max(0, y)) * w + Math.min(w - 1, Math.max(0, x)))] / 255;
  // how steep the cut's walls are
  const steep = 1.5;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // the canvas's y runs down the shield, its v up
      const dx = (at(x + 1, y) - at(x - 1, y)) * steep;
      const dy = (at(x, y + 1) - at(x, y - 1)) * steep;
      const l = Math.hypot(dx, dy, 1);
      const i = 4 * (y * w + x);
      out.data[i] = ((-dx / l) * 0.5 + 0.5) * 255;
      out.data[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      out.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      out.data[i + 3] = 255;
    }
  }
  sctx.filter = "none";
  sctx.putImageData(out, 0, 0);
  const normals = new CanvasTexture(soft);
  normals.colorSpace = NoColorSpace;
  normals.anisotropy = 16;
  return normals;
}

function CabinetCup({ slug }: { slug: string }) {
  const { scene } = useGLB(TROPHY_FILES[slug] ?? CUP_FILE);
  const title = projects.find((p) => p.slug === slug)?.title ?? "";
  const plaque = useCanvasTexture(512, 118, (ctx, w, h) => {
    ctx.fillStyle = "#c9ad6e";
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(60,40,10,0.5)";
    ctx.lineWidth = 4;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    // (the trophies' plaque UVs follow glTF, top row first like the canvas: the
    // lettering was once drawn flipped for an older model and came out upside down)
    ctx.fillStyle = "#2a1d08";
    ctx.font = display(64, 700);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.letterSpacing = "3px";
    ctx.fillText(title.toUpperCase(), w / 2, h / 2 + 3, w - 40);
  });
  const env = useMetalEnvironment();
  const engraving = useShieldEngraving(slug);
  const object = useMemo(() => {
    const o = scene.clone(true);
    o.traverse((m: Object3D) => {
      const mesh = m as Mesh;
      if (!mesh.isMesh) return;
      const mat = (mesh.material as MeshStandardMaterial).clone();
      mat.envMapIntensity = 2.2;
      // The polished metals reflect a lit room all round (useMetalEnvironment):
      // the room's own reflections are black towards its open front, which is
      // where a trophy faces, so gold read brown and silver flat white or black.
      if (mat.name === "Gold" || mat.name === "Silver" || mat.name === "Plaque") mat.envMap = env;
      // Gold's own warm, saturated reflectance (polished gold reflects about
      // as much red as silver, much less blue), satin enough to keep its shape.
      if (mat.name === "Gold") {
        mat.color.setRGB(0.9, 0.6, 0.2);
        mat.roughness = 0.26;
        mat.envMapIntensity = 1.6;
      }
      // Silver as polished sterling: a bright, faintly cool reflectance. The
      // CVC shield is a flat plate leaning back towards the cabinet's spotlight,
      // which sits close to its mirror angle from the room, so at a satin
      // finish the light's broad sheen covered the whole face and it read as a
      // white card. Polished, the spotlight is a small glint (off the plate from
      // the usual views) and the face shows the room's reflection instead, with
      // the engraving dark against it.
      if (mat.name === "Silver") {
        mat.color.setRGB(0.56, 0.58, 0.61);
        mat.roughness = 0.11;
        mat.envMapIntensity = 1.25;
        if (engraving) {
          flattenShield(mesh.geometry);
          mat.map = engraving.map;
          mat.metalnessMap = engraving.map;
          mat.normalMap = engraving.normalMap;
        }
      }
      // the engraving's dark fill, a touch deeper so the spectrum lines read
      if (mat.name === "Plinth") mat.color.set("#0c0e13");
      if (mat.name === "Plaque") {
        const map = plaque.clone();
        map.flipY = false;
        map.needsUpdate = true;
        mat.map = map;
        mat.color.set("#ffffff");
        // brushed brass: the engraving stays legible under the reflections
        mat.metalness = 0.75;
        mat.roughness = 0.38;
        mat.envMapIntensity = 1.1;
      }
      mesh.material = mat;
      mesh.castShadow = true;
    });
    return o;
  }, [scene, plaque, env, engraving]);
  // the project trophies are slimmer than the old cup, so they stand a little larger
  return <primitive object={object} position-y={-0.0025 / SIZE} scale={1.3} />;
}
for (const file of Object.values(TROPHY_FILES)) useGLB.preload(file);

/** Swings the model's two glass doors open by `angle` radians. */
function swingDoors(cabinet: Object3D, angle: number) {
  const left = cabinet.getObjectByName("DoorLeft");
  const right = cabinet.getObjectByName("DoorRight");
  if (left) left.rotation.y = -angle;
  if (right) right.rotation.y = angle;
}

// The case's lining, matched by the light bake (blender/agent-cabinet/cabinet/bake_cabinet.py):
// a royal-navy back, a shade lighter than the room's navy so the case reads lit,
// and the cream linen deck the trophies stand on.
const BACKING = "#18275a";
const DECK = "#e3d9c3";

/**
 * The cabinet itself, modelled in Blender: a glazed case on a panelled walnut
 * cupboard. The trophies stand on a linen deck behind two glass doors that
 * swing open on the Projects page; their brass plaques run along the frieze
 * below, and the cupboard and drawers beneath are closed, so nothing reads as
 * an empty shelf.
 */
function CabinetModel({ walnut }: { walnut: Surface }) {
  const open = useEased(useIsAt("/projects"), 3);
  const metal = useMetalEnvironment();
  const object = useModel("cabinet.glb", (mesh, mat) => {
    mesh.receiveShadow = true;
    // the brass handles and plaque rails: satin brass reflecting a lit room (see useMetalEnvironment)
    if (mat.name === "Brass") {
      mat.envMap = metal;
      mat.color.setRGB(0.8, 0.56, 0.22);
      mat.envMapIntensity = 1.5;
    }
    if (mat.name === "Walnut") return surfaceMaterial(walnut, { color: "#5a3b24", roughness: 0.4, varnish: 0.6 });
    if (mat.name === "Backing") return new MeshStandardMaterial({ color: BACKING, roughness: 0.9 });
    if (mat.name === "Deck") return new MeshStandardMaterial({ color: DECK, roughness: 0.92 });
    if (mat.name === "LED") return new MeshBasicMaterial({ color: new Color(1.1, 1.05, 0.9), toneMapped: false });
    if (mat.name === "Glass") {
      // Clean glass: it only adds its reflections (stronger at glancing angles,
      // as real glass does) and never lays a grey veil over the trophies. A
      // touch of roughness spreads the cabinet spotlight's reflection into a
      // faint sheen instead of a hot white spot on the open door; the room's
      // soft reflections are boosted to make up for the low opacity.
      mesh.castShadow = false;
      return new MeshStandardMaterial({
        color: "#000000",
        roughness: 0.32,
        metalness: 0,
        envMapIntensity: 6,
        transparent: true,
        opacity: 0.25,
        blending: AdditiveBlending,
        depthWrite: false,
      });
    }
    if (mat.name === "DoorFrame") {
      // The door stiles are a few pixels wide; a polished finish sparkled along
      // them as dotted highlights. Brushed steel shades evenly.
      mat.roughness = 0.5;
      mat.envMapIntensity = 1.2;
      // the piano hinges share faces with the door stiles; let the stiles win
      if (mesh.name === "Hinges") {
        mat.polygonOffset = true;
        mat.polygonOffsetFactor = 1;
        mat.polygonOffsetUnits = 2;
      }
    }
  }, { light: "cabinet" });
  useMemo(() => {
    // clicks pass through the glass and doors to the trophies
    for (const n of ["DoorLeft", "DoorRight", "LED", "LEDChannel"]) object.getObjectByName(n)?.traverse((m: Object3D) => (m.raycast = noHit));
    // one plaque under each trophy
    for (let i = 0; i < 5; i++) {
      const plaque = object.getObjectByName(`Plaque${i}`);
      if (!plaque) continue;
      plaque.visible = i < SLOTS.length;
      if (plaque.visible) plaque.position.x = SLOTS[i];
    }
  }, [object]);
  useFrame(() => swingDoors(object, smooth(open.current) * 1.9));
  return <primitive object={object} />;
}
preloadModel("cabinet.glb");

let footShadow: CanvasTexture | null = null;
/**
 * A soft contact shadow, as an alpha map (grey levels: three reads its green
 * channel): darkest under the plinth, gone a few centimetres out.
 */
function getFootShadow() {
  if (!footShadow) {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d")!;
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.45, "#e6e6e6");
    g.addColorStop(0.6, "#808080");
    g.addColorStop(0.8, "#242424");
    g.addColorStop(1, "#000000");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    footShadow = new CanvasTexture(c);
  }
  return footShadow;
}
// the shadow's strength while the trophy stands on the deck
const FOOT_SHADOW = 0.55;

/** One project's trophy. Clickable from anywhere: it opens that project and lifts out. */
const VARIETY: { size: number; turn: number }[] = [
  // each trophy is its own model now; they face the room so their plaques read
  { size: 1, turn: 0 },
  { size: 1, turn: 0 },
  { size: 1, turn: 0 },
  { size: 1, turn: 0 },
];

function Trophy({ index, slug }: { index: number; slug: string }) {
  const variety = VARIETY[index % VARIETY.length];
  const pathname = usePath();
  const selected = pathname === `/projects/${slug}`;
  const t = useEased(selected, 3);
  const ref = useRef<Group>(null);
  const shadow = useRef<MeshBasicMaterial>(null);
  const hit = useRef<Mesh>(null);
  const spin = useRef(0);

  const home: [number, number, number] = [slotX(index), SHELF_Y, 0];
  const out: [number, number, number] = [0, 1.2, D / 2 + 0.55];

  useFrame((state, dt) => {
    const g = ref.current;
    if (!g) return;
    const k = springOut(t.current);
    // With reduced motion the trophy comes forward but doesn't bob or spin.
    const still = prefersReducedMotion();
    // Positions are relative to the trophy's own shelf spot (the hotspot sits there).
    g.position.set(
      (out[0] - home[0]) * k,
      (out[1] - home[1]) * k + Math.sin(k * Math.PI) * 0.25 + (still ? 0 : Math.sin(state.clock.elapsedTime * 1.5) * 0.02 * k),
      (out[2] - home[2]) * k,
    );
    spin.current = selected && !still ? spin.current + dt * 0.8 : spin.current * (1 - Math.min(dt * 3, 1));
    // The cups are round and read from any side, so they turn all the way.
    // The shield is a flat plate with a bare back and a strut: turned round,
    // half the time its open project showed a blank brown slab, so it sways
    // to either side instead, its engraved face always to the room.
    // (Eased in and out with the lift, so it settles straight on the shelf.)
    const turn = slug === SHIELD_SLUG ? (still ? 0 : Math.sin(state.clock.elapsedTime * 0.8) * 0.5 * k) : spin.current;
    g.rotation.y = turn + variety.turn * (1 - k);
    g.scale.setScalar(SIZE * (variety.size + (1 - variety.size) * k) + k * 0.5);
    // its shadow on the deck goes as it lifts off
    if (shadow.current) shadow.current.opacity = FOOT_SHADOW * Math.max(0, 1 - t.current * 3);
    // The generous click box only while it stands on the shelf. Lifted out,
    // enlarged and spinning, the box grew with it and swept over the trophies
    // beside it (the shield behind it got no clicks at all), and as the open
    // page's own trophy it did nothing with them. Out here the cup itself is
    // big enough to click, and takes clicks only where it's drawn.
    const box = hit.current;
    const onShelf = t.current < 0.02;
    if (box && (box.raycast === noHit) === onShelf) box.raycast = onShelf ? Mesh.prototype.raycast : noHit;
  });

  return (
    <Hotspot
      href={`/projects/${slug}`}
      label={projects[index].title}
      // anchored at this trophy's spot, so its label and arrow sit right above it
      position={home}
      labelPosition={[0, 0.62, 0.05]}
    >
      {/* sat on the linen deck (its top is 2.5 mm under SHELF_Y), falling a touch behind, away from the LED */}
      <mesh position={[0, -0.0015, -0.012]} rotation-x={-Math.PI / 2} raycast={noHit}>
        <planeGeometry args={[0.3, 0.24]} />
        <meshBasicMaterial ref={shadow} color="#000000" alphaMap={getFootShadow()} transparent opacity={FOOT_SHADOW} depthWrite={false} />
      </mesh>
      <group ref={ref}>
        <Optional fallback={<Cup />}>
          <CabinetCup slug={slug} />
        </Optional>
        {/* invisible, generous click target: the cup itself is thin and hard to hit */}
        <mesh ref={hit} position={[0, 0.18, 0]}>
          <boxGeometry args={[0.3, 0.46, 0.3]} />
          <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
        </mesh>
      </group>
    </Hotspot>
  );
}


// The back panel's front face, and the span a downlight's scallop covers on it:
// from just under the LED channel down to the trophy shelf.
const BACK_Z = -0.226;
const SCALLOP_TOP = H - 0.08;
const SCALLOP_H = SCALLOP_TOP - SHELF_Y;

/**
 * A downlight's scallop: a bright arch just below the light that spreads and
 * fades as it falls, with soft sides so neighbouring pools blend.
 */
function useScallopTexture() {
  return useCanvasTexture(
    128,
    256,
    (ctx, w, h) => {
      ctx.save();
      ctx.translate(w / 2, h * 0.02);
      ctx.scale(0.5, 1);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, h * 0.98);
      g.addColorStop(0, "rgba(255,255,255,0.95)");
      g.addColorStop(0.12, "rgba(255,255,255,0.7)");
      g.addColorStop(0.4, "rgba(255,255,255,0.22)");
      g.addColorStop(0.7, "rgba(255,255,255,0.05)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(-w / 0.5, 0, (2 * w) / 0.5, h);
      ctx.restore();
      // fade out towards the sides, so no pool ends in a hard edge
      const sides = ctx.createLinearGradient(0, 0, w, 0);
      sides.addColorStop(0, "rgba(0,0,0,0)");
      sides.addColorStop(0.3, "rgba(0,0,0,1)");
      sides.addColorStop(0.7, "rgba(0,0,0,1)");
      sides.addColorStop(1, "rgba(0,0,0,0)");
      ctx.globalCompositeOperation = "destination-in";
      ctx.fillStyle = sides;
      ctx.fillRect(0, 0, w, h);
      ctx.globalCompositeOperation = "source-over";
      // the light's own shield cuts off the very top
      const top = ctx.createLinearGradient(0, 0, 0, h * 0.08);
      top.addColorStop(0, "rgba(0,0,0,1)");
      top.addColorStop(1, "rgba(0,0,0,0)");
      ctx.fillStyle = top;
      ctx.fillRect(0, 0, w, h * 0.08);
    },
    undefined,
    1,
  );
}

export function TrophyCabinet() {
  const walnut = useSurface("walnut", [1, 1.5], 0.6);
  const scallop = useScallopTexture();
  return (
    <Hotspot
      href="/projects"
      label="the trophy cabinet"
     
      position={[CABINET_X, 0, ROOM.BACK + D / 2 + 0.06]}
      labelPosition={[0, H + 0.3, 0.4]}
    >
      {/* walnut body, glass shelves, LED, plaques and opening doors: modelled in Blender */}
      <Optional>
        <CabinetModel walnut={walnut} />
      </Optional>
      <pointLight position={[0, H - 0.3, 0.15]} intensity={2.5} distance={3} color="#ffe7bd" />
      {/* the soft arch each trophy's downlight throws on the back panel (it
          replaces solid-looking light cones). Light on navy cloth comes back
          navy, only brighter, so the arch adds blue: a warm tint here read as
          grey smudges on the lining. */}
      {SLOTS.map((x) => (
        <mesh key={x} position={[x, SCALLOP_TOP - SCALLOP_H / 2, BACK_Z + 0.002]} raycast={noHit}>
          <planeGeometry args={[SPACING, SCALLOP_H]} />
          <meshBasicMaterial map={scallop} color="#5a74d6" transparent opacity={0.22} blending={AdditiveBlending} depthWrite={false} />
        </mesh>
      ))}
      <Sign text="PROJECTS" width={1.22} height={0.235} primary position={[0, H + 0.16, D / 2 - 0.06]} />

      {projects.map((p, i) => (
        <Trophy key={p.slug} index={i} slug={p.slug} />
      ))}
    </Hotspot>
  );
}
