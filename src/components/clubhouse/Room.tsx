"use client";

import { useLoader, type ThreeElements } from "@react-three/fiber";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  AdditiveBlending,
  BufferAttribute,
  CanvasTexture,
  Color,
  DoubleSide,
  Matrix4,
  MeshBasicMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  type BufferGeometry,
  type InstancedMesh,
  type Mesh,
  type Texture,
} from "three";
import { MeshReflectorMaterial } from "@react-three/drei";
import { site } from "@/content/site";
import { LOOK, TYPE } from "./looks";
import { LIGHTMAP_DIR, LIGHTMAPS, lightmapIntensity, type LightmapName } from "./lightmaps";
import { preloadModel, useModel } from "./useModel";
import {
  C,
  display,
  face,
  rng,
  useCanvasMask,
  useCanvasTexture,
  useGlowTexture,
} from "./helpers";
import { surfaceMaterial, tintFor, useSurface, type Surface } from "./surfaces";
import { assetUrl } from "@/lib/assets";
import { LightmapLoader } from "./loaders";
import { Optional } from "./Optional";

export const ROOM = { H: 3.4, BACK: -5, FRONT: 9, HALF: 4.9 };
// The tunnel opening in the back wall
export const TUNNEL = { x: -3.75, width: 1.2, height: 2.5 };

/**
 * Lighting for the floor, walls and ceiling, baked in Blender (scripts in the
 * repo's blender/ folder): soft shadows, light pooling under the fixtures and
 * light bouncing into the corners, saved as textures. These surfaces are drawn
 * unlit with the baked light, which looks far more real and costs less than
 * lighting them every frame.
 */
function useLightmaps(): Record<string, Texture> {
  const urls = useMemo(() => LIGHTMAPS.map((n) => assetUrl(`${LIGHTMAP_DIR}/${n}.webp`)), []);
  // retried if a download fails; one that never loads is lit evenly (see loaders.ts)
  const list = useLoader(LightmapLoader, urls);
  return useMemo(() => Object.fromEntries(LIGHTMAPS.map((n, i) => [n, list[i]])), [list]);
}

/**
 * Fitted club carpet: a fine pile (thousands of tiny light and dark fibres) over
 * deep navy, and fully matte. It replaced a shiny resin floor, whose plastic
 * sheen was a big part of why the room looked like a game. The fibres are drawn
 * in a few batched paths (one per shade), not one fill per fibre, which kept
 * the page busy for a noticeable moment while it loaded.
 */
function Floor({ light }: { light: Texture }) {
  const depth = ROOM.FRONT - ROOM.BACK;
  // a photographed loop-pile carpet's texture, about 50 cm per repeat, tinted club navy
  const carpet = useSurface("carpet", [(ROOM.HALF * 2) / 0.5, depth / 0.5]);
  const tint = useMemo(() => tintFor("carpet", LOOK.floorTint ?? C.floor), []);
  if (LOOK.floor === "polished") return <PolishedFloor light={light} />;
  return (
    <mesh name="shell-floor" rotation-x={-Math.PI / 2} position={[0, 0, (ROOM.FRONT + ROOM.BACK) / 2]} receiveShadow>
      <planeGeometry args={[ROOM.HALF * 2, depth]} />
      <meshBasicMaterial map={carpet.map} color={tint} lightMap={light} lightMapIntensity={lightmapIntensity("shell-floor")} />
    </mesh>
  );
}

/** A sealed, polished floor that mirrors the room softly (the "matchday" look). */
function PolishedFloor({ light }: { light: Texture }) {
  const depth = ROOM.FRONT - ROOM.BACK;
  const plaster = useSurface("plaster", [(ROOM.HALF * 2) / 2.4, depth / 2.4]);
  // phones and tablets skip the second render a mirror costs (the room's captured reflections
  // give the sheen); judged by touch, not width, so a narrow desktop window keeps the mirror
  const [lite] = useState(() => window.matchMedia("(pointer: coarse)").matches);
  if (lite) {
    return (
      <mesh name="shell-floor" rotation-x={-Math.PI / 2} position={[0, 0, (ROOM.FRONT + ROOM.BACK) / 2]} receiveShadow>
        <planeGeometry args={[ROOM.HALF * 2, depth]} />
        <meshStandardMaterial map={plaster.map} color="#3a3f4c" roughness={0.3} lightMap={light} lightMapIntensity={lightmapIntensity("shell-floor") * 0.35} />
      </mesh>
    );
  }
  return (
    <mesh name="shell-floor" rotation-x={-Math.PI / 2} position={[0, 0, (ROOM.FRONT + ROOM.BACK) / 2]} receiveShadow>
      <planeGeometry args={[ROOM.HALF * 2, depth]} />
      <MeshReflectorMaterial
        map={plaster.map}
        color="#3a3f4c"
        roughness={0.4}
        metalness={0}
        lightMap={light}
        lightMapIntensity={lightmapIntensity("shell-floor") * 0.35}
        resolution={1024}
        blur={[420, 160]}
        mixBlur={1.3}
        mixStrength={0.6}
        distortionMap={plaster.map}
        distortion={0.015}
        mixContrast={1}
        depthScale={0}
        mirror={0}
      />
    </mesh>
  );
}

// Four taps on a rotated grid a quarter-pixel apart, from one mip level finer
// than the GPU would pick: plain trilinear filtering blends in a mip level
// smaller than the lettering is on screen, which made it look soft from across
// the room. Used on the motto's and crest's masks.
const SHARP_ALPHA = /* glsl */ `
float sharpMask( sampler2D tex, vec2 uv ) {
  vec2 dx = dFdx( uv );
  vec2 dy = dFdy( uv );
  return 0.25 * (
    texture2D( tex, uv + 0.125 * dx + 0.375 * dy, -1.0 ).g +
    texture2D( tex, uv - 0.375 * dx + 0.125 * dy, -1.0 ).g +
    texture2D( tex, uv - 0.125 * dx - 0.375 * dy, -1.0 ).g +
    texture2D( tex, uv + 0.375 * dx - 0.125 * dy, -1.0 ).g );
}
`;
// Module-level so both materials share one program.
function crispMask(shader: { fragmentShader: string }) {
  shader.fragmentShader = shader.fragmentShader
    .replace("#include <common>", `#include <common>\n${SHARP_ALPHA}`)
    .replace("#include <alphamap_fragment>", "#ifdef USE_ALPHAMAP\n\tdiffuseColor.a *= sharpMask( alphaMap, vAlphaMapUv );\n#endif");
}

/** The initials in a centre circle, woven into the carpet a shade lighter than it (bright painted lines read as a game lobby). Drawn as a mask, so the edges filter cleanly. */
function Crest() {
  // The club crest, inlaid in brass: an outer ring with the club's name around
  // it, and a shield with three reeds rising through it ("a thinking reed") and
  // the initials. Strokes are kept heavy enough to read from across the room.
  const mask = useCanvasMask(
    1024,
    1024,
    (ctx, w) => {
      const c = w / 2;
      ctx.strokeStyle = "#fff";
      ctx.fillStyle = "#fff";
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      // rings
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(c, c, 492, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(c, c, 388, 0, Math.PI * 2);
      ctx.stroke();
      // the name around the ring, top and bottom
      ctx.font = display(58, 700);
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      const around = (text: string, start: number, dir: 1 | -1) => {
        const spacing = 0.085;
        const span = (text.length - 1) * spacing;
        [...text].forEach((ch, k) => {
          const a = start - (dir * span) / 2 + dir * k * spacing;
          ctx.save();
          ctx.translate(c + Math.cos(a) * 440, c + Math.sin(a) * 440);
          ctx.rotate(a + (dir > 0 ? Math.PI / 2 : -Math.PI / 2));
          ctx.fillText(ch, 0, 0);
          ctx.restore();
        });
      };
      around("ABHI'S CLUBHOUSE", -Math.PI / 2, 1);
      around("EST 2026", Math.PI / 2, -1);
      // two stars where the words meet
      for (const sx of [-1, 1]) {
        ctx.save();
        ctx.translate(c + sx * 440, c);
        ctx.beginPath();
        for (let k = 0; k < 10; k++) {
          const r = k % 2 ? 9 : 22;
          const a = -Math.PI / 2 + (k * Math.PI) / 5;
          ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fill();
        ctx.restore();
      }
      // the shield
      ctx.lineWidth = 12;
      ctx.beginPath();
      ctx.moveTo(c - 210, c - 250);
      ctx.lineTo(c + 210, c - 250);
      ctx.lineTo(c + 210, c - 20);
      ctx.bezierCurveTo(c + 210, c + 170, c + 90, c + 250, c, c + 300);
      ctx.bezierCurveTo(c - 90, c + 250, c - 210, c + 170, c - 210, c - 20);
      ctx.closePath();
      ctx.stroke();
      // three reeds rising through the shield, bending a little, each with a seed head
      ctx.lineWidth = 9;
      for (const [x0, bend, top] of [[-60, -40, -300], [0, 12, -340], [60, 46, -290]] as const) {
        ctx.beginPath();
        ctx.moveTo(c + x0 * 0.4, c + 250);
        ctx.quadraticCurveTo(c + x0, c, c + x0 + bend, c + top);
        ctx.stroke();
        ctx.save();
        ctx.translate(c + x0 + bend, c + top + 34);
        ctx.rotate(bend / 260);
        ctx.beginPath();
        ctx.ellipse(0, 0, 13, 40, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
        // a leaf off each stem
        ctx.beginPath();
        ctx.moveTo(c + x0 * 0.7, c + 90);
        ctx.quadraticCurveTo(c + x0 * 0.7 + (x0 >= 0 ? 70 : -70), c + 40, c + x0 * 0.7 + (x0 >= 0 ? 110 : -110), c - 30);
        ctx.stroke();
      }
      // the initials across the lower shield, on a cleared band so the reeds pass behind them
      ctx.globalCompositeOperation = "destination-out";
      ctx.fillRect(c - 170, c + 82, 340, 136);
      ctx.globalCompositeOperation = "source-over";
      ctx.font = display(150, 800);
      ctx.fillText(site.initials, c, c + 150);
    },
    1.5,
  );
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.004, -0.6]}>
      <planeGeometry args={[2.4, 2.4]} />
      <meshStandardMaterial
        color={LOOK.floor === "polished" ? "#d9b166" : LOOK.bake ? "#c9a55a" : "#4a5fa8"}
        alphaMap={mask}
        opacity={LOOK.floor === "polished" ? 1 : LOOK.bake ? 0.9 : 0.45}
        transparent
        metalness={LOOK.floor === "polished" ? 0.85 : 0}
        roughness={LOOK.floor === "polished" ? 0.28 : 0.9}
        emissive={LOOK.floor === "polished" ? "#6a4c1c" : LOOK.bake ? "#2a1e0a" : "#000000"}
        depthWrite={false}
        onBeforeCompile={crispMask}
      />
    </mesh>
  );
}

// The motto's plane: 488 canvas units per metre, as before.
const MOTTO = { width: 4.8, height: 0.46 };

/** Pascal. Squeezed to fit if the line is wider than the wall space. */
function drawMotto(ctx: CanvasRenderingContext2D, w: number, h: number, blur = 0) {
  ctx.fillStyle = "#fff";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  // 1.4x the old cap height and the heaviest weight, so it reads from the door
  ctx.font = face("motto", 134);
  ctx.letterSpacing = `${Math.round(134 * (TYPE.motto.tracking ?? 0.15))}px`;
  const line = "MAN IS BUT A THINKING REED";
  const width = ctx.measureText(line).width;
  ctx.translate(w / 2, h / 2);
  if (width > w * 0.96) ctx.scale((w * 0.96) / width, 1);
  if (blur) {
    // only the blurred shadow lands on the canvas: the text itself is drawn far off to the left
    // (shadow offsets and blur are in canvas pixels, outside the transform)
    const far = w * 4;
    ctx.shadowColor = "#fff";
    ctx.shadowBlur = blur;
    ctx.shadowOffsetX = far * ctx.getTransform().a;
    ctx.fillText(line, -far, 0);
    ctx.fillText(line, -far, 0);
  } else {
    // the serif's hairlines broke up from across the room: a same-colour outline thickens them
    ctx.strokeStyle = "#fff";
    ctx.lineWidth = 5;
    ctx.lineJoin = "round";
    ctx.strokeText(line, 0, 0);
    ctx.fillText(line, 0, 0);
  }
}

function Motto() {
  const mask = useCanvasMask(2340, 224, (ctx, w, h) => drawMotto(ctx, w, h));
  return (
    <>
      <mesh position={[0, 2.88, ROOM.BACK + 0.012]}>
        <planeGeometry args={[MOTTO.width, MOTTO.height]} />
        {/* Unlit deepest navy: lit paint went blue-grey against the pale wall and
            lost its contrast. No depth write, so the cove glow still shows around the letters. */}
        <meshBasicMaterial color={C.navyDeep} alphaMap={mask} transparent depthWrite={false} onBeforeCompile={crispMask} />
      </mesh>
      {LOOK.halo ? <MottoHalo /> : null}
    </>
  );
}

/** Halo-lit letters: a warm glow on the wall behind them, so they stand off it. */
function MottoHalo() {
  // the motto's width at half resolution, with room above and below for the glow to spread
  const glow = useCanvasMask(1170, 160, (ctx) => {
    ctx.scale(0.5, 0.5);
    drawMotto(ctx, 2340, 320, 22);
  }, 1);
  return (
    <>
      <mesh position={[0, 2.88, ROOM.BACK + 0.01]}>
        <planeGeometry args={[MOTTO.width, MOTTO.height * (320 / 224)]} />
        <meshBasicMaterial color="#ffc27a" alphaMap={glow} transparent opacity={0.38} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
    </>
  );
}

/**
 * The wall and ceiling detail modules, modelled in Blender (wall-details.glb):
 * a slat, felt backing, oak rail, cove light, ceiling slot light and speaker.
 * Wall modules are 1 m long in the Wall's frame and get stretched along it;
 * ceiling modules hang just below the ceiling plane. The light strips glow unlit.
 */
function useWallDetails(oak?: Surface) {
  const object = useModel("wall-details.glb", (mesh, mat) => {
    if (mat.name === "Glow") return new MeshBasicMaterial({ color: new Color(1.08, 1.06, 1.0), toneMapped: false });
    if (mat.name === "Diffuser") {
      mesh.geometry = footprintUVs(mesh.geometry);
      return slotMaterials().diffuser;
    }
    if (mat.name === "SlotTrim") {
      mesh.geometry = footprintUVs(mesh.geometry);
      return slotMaterials().trim;
    }
    if (mat.name === "Oak" && oak) return surfaceMaterial(oak, { color: C.wood, roughness: 0.45, varnish: 0.45 });
  });
  return (name: string) => object.getObjectByName(name) as Mesh;
}
preloadModel("wall-details.glb");

const uvCache = new WeakMap<BufferGeometry, BufferGeometry>();

/** A copy of a ceiling part with UVs from its footprint: u across the slot (x), v along it (z). */
function footprintUVs(geometry: BufferGeometry) {
  let out = uvCache.get(geometry);
  if (!out) {
    out = geometry.clone();
    out.computeBoundingBox();
    const { min, max } = out.boundingBox!;
    const pos = out.attributes.position;
    const uv = new Float32Array(pos.count * 2);
    for (let i = 0; i < pos.count; i++) {
      uv[i * 2] = (pos.getX(i) - min.x) / (max.x - min.x);
      uv[i * 2 + 1] = (pos.getZ(i) - min.z) / (max.z - min.z);
    }
    out.setAttribute("uv", new BufferAttribute(uv, 2));
    uvCache.set(geometry, out);
  }
  return out;
}

/** A texture drawn once from a 2D draw function (module-level, shared). */
function canvasTexture(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  draw(canvas.getContext("2d")!);
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.anisotropy = 16;
  return tex;
}

let slot: { diffuser: MeshBasicMaterial; trim: MeshBasicMaterial } | undefined;

/**
 * The slot lights' opal diffuser and trim. The diffuser is brightest down its
 * middle and falls off softly to its edges and ends, like a real LED lens,
 * instead of a flat white bar; the trim is a satin flange that catches the
 * diffuser's light next to it and fades to the tone of the lit ceiling beside
 * it (it was near-black). Low contrast at both edges is also what stops the
 * strips from stair-stepping.
 */
function slotMaterials() {
  if (!slot) {
    const across = (ctx: CanvasRenderingContext2D, w: number, h: number, stops: [number, string][]) => {
      const g = ctx.createLinearGradient(0, 0, w, 0);
      for (const [t, c] of stops) g.addColorStop(t, c);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
    };
    const diffuser = canvasTexture(128, 1024, (ctx) => {
      across(ctx, 128, 1024, [
        [0, "#b9c0d0"],
        [0.08, "#d6dae3"],
        [0.25, "#eff1f5"],
        [0.5, "#ffffff"],
        [0.75, "#eff1f5"],
        [0.92, "#d6dae3"],
        [1, "#b9c0d0"],
      ]);
      // ends: the last few centimetres dim into the end caps
      for (const [y0, y1] of [[0, 8], [1024, 1016]]) {
        const g = ctx.createLinearGradient(0, y0, 0, y1);
        g.addColorStop(0, "rgba(40,44,58,0.6)");
        g.addColorStop(1, "rgba(40,44,58,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, Math.min(y0, y1), 128, 8);
      }
    });
    // the diffuser spans 0.287..0.713 of the trim's width
    const trim = canvasTexture(256, 4, (ctx) => {
      // no thin highlights: a line that narrow breaks into dots on the diagonal slots
      across(ctx, 256, 4, [
        [0, "#7a84a6"],
        [0.12, "#7e88a9"],
        [0.24, "#99a2bc"],
        [0.287, "#b2b9cb"],
        [0.713, "#b2b9cb"],
        [0.76, "#99a2bc"],
        [0.88, "#7e88a9"],
        [1, "#7a84a6"],
      ]);
    });
    slot = {
      diffuser: new MeshBasicMaterial({ map: diffuser, color: new Color(0.95, 0.94, 0.9).multiplyScalar(LOOK.strips), toneMapped: false }),
      trim: new MeshBasicMaterial({ map: trim }),
    };
  }
  return slot;
}

/** One part of a module as its own mesh (sharing the model's geometry and material), stretched to `length`. */
function Part({ mesh, length = 1, castShadow = false }: { mesh: Mesh; length?: number; castShadow?: boolean }) {
  return <mesh geometry={mesh.geometry} material={mesh.material} scale-x={length} castShadow={castShadow} receiveShadow />;
}

/** Navy acoustic slats over a dark felt backing. */
function Slats({ length, part }: { length: number; part: (name: string) => Mesh }) {
  const ref = useRef<InstancedMesh>(null);
  const pitch = 0.075;
  const count = Math.max(1, Math.floor(length / pitch));
  const slat = part("Slat");
  useLayoutEffect(() => {
    const mesh = ref.current;
    if (!mesh) return;
    const m = new Matrix4();
    const step = length / count;
    // the slat is modelled in place (floor to rail, off the felt): only spread it along the wall
    for (let i = 0; i < count; i++) {
      m.makeTranslation(-length / 2 + (i + 0.5) * step, 0, 0);
      mesh.setMatrixAt(i, m);
    }
    mesh.instanceMatrix.needsUpdate = true;
    mesh.computeBoundingSphere();
  }, [length, count]);
  return (
    <>
      <Part mesh={part("Felt")} length={length} />
      <instancedMesh ref={ref} args={[slat.geometry, slat.material, count]} receiveShadow />
    </>
  );
}

/** The slatted panelling, oak rail and cove light along one wall. */
function WallModules({ length, oak }: { length: number; oak: Surface }) {
  const part = useWallDetails(oak);
  return (
    <>
      <Slats length={length} part={part} />
      <Part mesh={part("Rail")} length={length} castShadow />
      {/* cove light along the top, washing down the wall */}
      <Part mesh={part("Channel")} length={length} />
      <Part mesh={part("Glow")} length={length} />
    </>
  );
}

/** A wall: plaster above, slatted navy panelling below with an oak rail, and a glow at the top. */
function Wall({
  name,
  light,
  length,
  position,
  rotation = [0, 0, 0],
  corner,
}: {
  /** Which end of the wall (local -x or +x) meets another wall in a corner. */
  corner?: -1 | 1;
  /** Names the plaster mesh, so its baked lighting can find it. */
  name: string;
  light: Texture;
  length: number;
  position: [number, number, number];
  rotation?: [number, number, number];
}) {
  const { H } = ROOM;
  // photographed plaster's texture, 1.6 m per repeat, tinted the wall colour
  const plaster = useSurface("plaster", [length / 1.6, H / 1.6]);
  const tint = useMemo(() => tintFor("plaster", LOOK.wall ?? C.wall), []);
  // lacquered wall panels, 1.2 m wide, for the satin look
  const panels = useMemo(() => {
    const t = getPanelTexture().clone();
    t.repeat.set(length / 1.2, 1);
    t.needsUpdate = true;
    return t;
  }, [length]);
  const oak = useSurface("oak", [length / 2, 0.2], 0.5);
  const glow = useGlowTexture();
  return (
    <group position={position} rotation={rotation}>
      <mesh name={`shell-wall-${name}`} position={[0, H / 2, 0]}>
        <planeGeometry args={[length, H]} />
        {LOOK.walls === "satin" ? (
          // satin paint: the same baked light, plus a soft sheen from the spots and
          // the room's own reflections (flat unlit plaster read as chalky)
          <meshPhysicalMaterial
            map={panels}
            color={tint}
            roughness={0.38}
            metalness={0}
            clearcoat={0.55}
            clearcoatRoughness={0.22}
            envMapIntensity={0.6}
            lightMap={light}
            lightMapIntensity={lightmapIntensity(`shell-wall-${name}` as LightmapName) * 0.86}
          />
        ) : (
          <meshBasicMaterial map={plaster.map} color={tint} lightMap={light} lightMapIntensity={lightmapIntensity(`shell-wall-${name}` as LightmapName)} />
        )}
      </mesh>
      {/* slats on felt, oak rail and cove light: modelled in Blender */}
      <Optional>
        <WallModules length={length} oak={oak} />
      </Optional>
      {/* the corner falls off into shade */}
      {corner && (
        <EdgeShade length={H} width={0.8} opacity={0.42} position={[corner * (length / 2 - 0.4), H / 2, 0.014]} rotation={[0, 0, -corner * (Math.PI / 2)]} />
      )}
      {/* the cove light's wash down the wall */}
      <mesh position={[0, H - 0.6, 0.01]}>
        <planeGeometry args={[length, 1.2]} />
        <meshBasicMaterial map={glow} color="#fff1dc" transparent opacity={0.1} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  );
}

let panelTexture: CanvasTexture | null = null;
/**
 * One lacquered wall panel, full height: a recessed joint down its edge (a
 * shadow line with a lit lip beside it), a reveal at door-head height and a
 * faint vertical sheen, so the walls read as fitted panelling, not plaster.
 */
function getPanelTexture() {
  if (!panelTexture) {
    panelTexture = canvasTexture(512, 1024, (ctx) => {
      ctx.fillStyle = "#d6d3cc";
      ctx.fillRect(0, 0, 512, 1024);
      // a soft sheen down the middle of the panel
      const g = ctx.createLinearGradient(0, 0, 512, 0);
      g.addColorStop(0, "rgba(255,255,255,0)");
      g.addColorStop(0.5, "rgba(255,255,255,0.07)");
      g.addColorStop(1, "rgba(255,255,255,0)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 1024);
      // the joint at the panel edge
      ctx.fillStyle = "rgba(40,38,36,0.55)";
      ctx.fillRect(0, 0, 5, 1024);
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(5, 0, 2, 1024);
      // the reveal at door-head height (2.3 m of the 3.4 m wall)
      const y = Math.round((1 - 2.3 / ROOM.H) * 1024);
      ctx.fillStyle = "rgba(40,38,36,0.5)";
      ctx.fillRect(0, y, 512, 4);
      ctx.fillStyle = "rgba(255,255,255,0.3)";
      ctx.fillRect(0, y + 4, 512, 2);
    });
    panelTexture.wrapS = RepeatWrapping;
  }
  return panelTexture;
}

let shadeTexture: CanvasTexture | null = null;
/** A soft falloff from dark (top of the texture) to clear, eased like real occlusion. */
function getShadeTexture() {
  if (!shadeTexture) {
    shadeTexture = canvasTexture(4, 128, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 128);
      for (let i = 0; i <= 8; i++) g.addColorStop(i / 8, `rgba(4,6,16,${(1 - i / 8) ** 2.2})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 4, 128);
    });
  }
  return shadeTexture;
}

/**
 * Shade where two surfaces meet (ceiling edges, corners, the floor along the
 * walls): darkest at the local +y edge, fading out across `width`. Real rooms
 * fall off into these creases; without them the room read as evenly lit.
 */
function EdgeShade({ length, width, opacity, ...props }: { length: number; width: number; opacity: number } & ThreeElements["mesh"]) {
  return (
    <mesh {...props} renderOrder={1}>
      <planeGeometry args={[length, width]} />
      <meshBasicMaterial map={getShadeTexture()} transparent opacity={opacity} depthWrite={false} side={DoubleSide} polygonOffset polygonOffsetFactor={-2} />
    </mesh>
  );
}

/** Soft occlusion around the ceiling's edges and along the foot of the walls. */
function RoomShading() {
  const { H, BACK, FRONT, HALF } = ROOM;
  const depth = FRONT - BACK;
  const midZ = (FRONT + BACK) / 2;
  const c = 1.1; // ceiling band
  const f = 0.55; // floor band
  return (
    <>
      {/* ceiling: local +y turned towards each wall */}
      <EdgeShade length={HALF * 2} width={c} opacity={0.55} position={[0, H - 0.004, BACK + c / 2]} rotation={[-Math.PI / 2, 0, 0]} />
      <EdgeShade length={depth} width={c} opacity={0.55} position={[-HALF + c / 2, H - 0.004, midZ]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} />
      <EdgeShade length={depth} width={c} opacity={0.55} position={[HALF - c / 2, H - 0.004, midZ]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]} />
      {/* floor along the back and side walls */}
      <EdgeShade length={HALF * 2} width={f} opacity={0.4} position={[0, 0.004, BACK + f / 2]} rotation={[-Math.PI / 2, 0, 0]} />
      <EdgeShade length={depth} width={f} opacity={0.4} position={[-HALF + f / 2, 0.004, midZ]} rotation={[-Math.PI / 2, 0, Math.PI / 2]} />
      <EdgeShade length={depth} width={f} opacity={0.4} position={[HALF - f / 2, 0.004, midZ]} rotation={[-Math.PI / 2, 0, -Math.PI / 2]} />
    </>
  );
}

const SLOT_X = [-2.6, 0, 2.6];
const SPEAKER_X = [-3.9, 3.9];

/** The slot lights' housings and diffusers, and two round speakers, modelled in Blender. */
function CeilingModules() {
  const part = useWallDetails();
  return (
    <>
      {SLOT_X.map((x) => (
        <group key={x} position={[x, ROOM.H, -1.8]}>
          <Part mesh={part("Housing")} />
          <Part mesh={part("Diffuser")} />
        </group>
      ))}
      {SPEAKER_X.map((x) => (
        <group key={x} position={[x, ROOM.H, -3.6]}>
          <Part mesh={part("SpeakerTrim")} />
          <Part mesh={part("SpeakerGrille")} />
        </group>
      ))}
    </>
  );
}

/** Long recessed slot lights in the ceiling, and the speakers. */
function CeilingLights() {
  const glow = useGlowTexture();
  return (
    <>
      <Optional>
        <CeilingModules />
      </Optional>
      {SLOT_X.map((x) => (
        <group key={x} position={[x, ROOM.H - 0.005, -1.8]}>
          {/* light spilling onto the ceiling tiles either side of the slot */}
          {[-1, 1].map((side) => (
            <mesh key={side} rotation-x={Math.PI / 2} rotation-z={side * (Math.PI / 2)} position={[side * 0.42, -0.002, 0]}>
              <planeGeometry args={[5.6, 0.6]} />
              <meshBasicMaterial map={glow} color="#f1eadc" transparent opacity={0.13} blending={AdditiveBlending} depthWrite={false} />
            </mesh>
          ))}
        </group>
      ))}
    </>
  );
}

export function Room() {
  const { H, BACK, FRONT, HALF } = ROOM;
  const depth = FRONT - BACK;
  const midZ = (FRONT + BACK) / 2;
  const tl = TUNNEL.x - TUNNEL.width / 2;
  const tr = TUNNEL.x + TUNNEL.width / 2;
  const leftW = tl + HALF;
  const rightW = HALF - tr;
  // the plaster over the tunnel: the same photographed texture as the walls
  const plaster = useSurface("plaster", [TUNNEL.width / 1.6, (H - TUNNEL.height) / 1.6]);
  const plasterTint = useMemo(() => tintFor("plaster", LOOK.wall ?? C.wall), []);
  // 60cm acoustic ceiling tiles. Drawn at 512 with a wide, soft groove for the
  // seam (a dark core with shaded shoulders) rather than a thin hard line, so
  // the mip levels keep it as a clean line at grazing angles instead of dots.
  const ceilingTiles = useCanvasTexture(
    512,
    512,
    (ctx, w, h) => {
      const base = LOOK.ceiling === "acoustic" ? "#b8bcc6" : "#5a6482";
      ctx.fillStyle = base;
      ctx.fillRect(0, 0, w, h);
      const r = rng(5);
      // mineral-fibre surface: fine pits and flecks, lighter and darker in equal measure
      for (const [colour, a] of [["rgba(0,0,0,", 0.16], ["rgba(150,162,196,", 0.16]] as const) {
        for (const k of [0.35, 0.7, 1]) {
          ctx.fillStyle = `${colour}${a * k})`;
          ctx.beginPath();
          for (let i = 0; i < 2200; i++) ctx.rect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
          ctx.fill();
        }
      }
      // the seam, split across the tile's edges so it tiles: 4px core, 7px shoulders each side
      const seam = (horizontal: boolean) => {
        for (const [from, dir] of [[0, 1], [horizontal ? h : w, -1]] as const) {
          const g = horizontal
            ? ctx.createLinearGradient(0, from, 0, from + dir * 9)
            : ctx.createLinearGradient(from, 0, from + dir * 9, 0);
          g.addColorStop(0, "rgba(30,35,54,1)");
          g.addColorStop(0.22, "rgba(30,35,54,0.95)");
          g.addColorStop(0.55, "rgba(30,35,54,0.35)");
          g.addColorStop(1, "rgba(30,35,54,0)");
          ctx.fillStyle = g;
          if (horizontal) ctx.fillRect(0, dir > 0 ? 0 : h - 9, w, 9);
          else ctx.fillRect(dir > 0 ? 0 : w - 9, 0, 9, h);
        }
      };
      // the acoustic ceiling is seamless plaster: only a faint panel line every few tiles
      if (LOOK.ceiling !== "acoustic") {
        seam(true);
        seam(false);
      }
    },
    [(HALF * 2) / 0.6, depth / 0.6],
  );

  const lm = useLightmaps();
  return (
    <group>
      <Floor light={lm["shell-floor"]} />
      <Crest />

      {/* Back wall, split around the tunnel */}
      <Wall name="back-left" corner={-1} light={lm["shell-wall-back-left"]} length={leftW} position={[-HALF + leftW / 2, 0, BACK]} />
      <Wall name="back-right" corner={1} light={lm["shell-wall-back-right"]} length={rightW} position={[HALF - rightW / 2, 0, BACK]} />
      <mesh position={[TUNNEL.x, TUNNEL.height + (H - TUNNEL.height) / 2, BACK]}>
        <planeGeometry args={[TUNNEL.width, H - TUNNEL.height]} />
        <meshStandardMaterial map={plaster.map} color={plasterTint} roughness={0.95} />
      </mesh>
      {/* Side walls */}
      <Wall name="left" corner={1} light={lm["shell-wall-left"]} length={depth} position={[-HALF, 0, midZ]} rotation={[0, Math.PI / 2, 0]} />
      <Wall name="right" corner={-1} light={lm["shell-wall-right"]} length={depth} position={[HALF, 0, midZ]} rotation={[0, -Math.PI / 2, 0]} />
      {/* Ceiling */}
      <mesh name="shell-ceiling" rotation-x={Math.PI / 2} position={[0, H, midZ]}>
        <planeGeometry args={[HALF * 2, depth]} />
        <meshBasicMaterial map={ceilingTiles} lightMap={lm["shell-ceiling"]} lightMapIntensity={lightmapIntensity("shell-ceiling")} />
      </mesh>
      <CeilingLights />
      <RoomShading />
      <Motto />
    </group>
  );
}
