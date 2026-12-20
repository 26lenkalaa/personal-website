"use client";

import { useTexture } from "@react-three/drei";
import { Suspense, useLayoutEffect, useMemo, useRef } from "react";
import {
  AdditiveBlending,
  Color,
  Matrix4,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  type InstancedMesh,
  type Mesh,
  type Texture,
} from "three";
import { site } from "@/content/site";
import { withBase } from "@/lib/withBase";
import { LIGHTMAPS, lightmapIntensity, type LightmapName } from "./lightmaps";
import { preloadModel, useModel } from "./useModel";
import {
  C,
  display,
  rng,
  useCanvasTexture,
  useGlowTexture,
  usePlasterTexture,
  useWoodTexture,
} from "./helpers";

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
  const urls = useMemo(() => Object.fromEntries(LIGHTMAPS.map((n) => [n, withBase(`/lightmaps/${n}.webp`)])), []);
  const tex = useTexture(urls) as Record<string, Texture>;
  return useMemo(() => {
    for (const t of Object.values(tex)) {
      t.flipY = false; // baked in Blender's UV space, like a glTF texture
      t.colorSpace = SRGBColorSpace;
      t.needsUpdate = true;
    }
    return tex;
  }, [tex]);
}

/**
 * Fitted club carpet: a fine pile (thousands of tiny light and dark fibres) over
 * deep navy, and fully matte. It replaced a shiny resin floor, whose plastic
 * sheen was a big part of why the room looked like a game.
 */
function Floor({ light }: { light: Texture }) {
  const tex = useCanvasTexture(
    1024,
    1024,
    (ctx, w, h) => {
      const r = rng(11);
      ctx.fillStyle = C.floor;
      ctx.fillRect(0, 0, w, h);
      // pile: short fibres, slightly lighter and darker than the base
      for (let i = 0; i < 60000; i++) {
        const light = r() < 0.5;
        ctx.fillStyle = light ? `rgba(190,205,255,${0.03 + r() * 0.05})` : `rgba(4,8,22,${0.06 + r() * 0.1})`;
        ctx.fillRect(r() * w, r() * h, 1 + r() * 1.5, 1 + r() * 1.5);
      }
      // the faintest tufted rows, as in a woven carpet
      for (let y = 0; y < h; y += 4) {
        ctx.fillStyle = "rgba(4,8,22,0.035)";
        ctx.fillRect(0, y, w, 1);
      }
    },
    [9, 12],
  );
  const depth = ROOM.FRONT - ROOM.BACK;
  return (
    <mesh name="shell-floor" rotation-x={-Math.PI / 2} position={[0, 0, (ROOM.FRONT + ROOM.BACK) / 2]} receiveShadow>
      <planeGeometry args={[ROOM.HALF * 2, depth]} />
      <meshBasicMaterial map={tex} lightMap={light} lightMapIntensity={lightmapIntensity("shell-floor")} />
    </mesh>
  );
}

function Crest() {
  const tex = useCanvasTexture(
    1024,
    1024,
    (ctx, w) => {
    const c = w / 2;
    ctx.strokeStyle = C.lily;
    ctx.fillStyle = C.lily;
    ctx.globalAlpha = 0.6;
    ctx.lineWidth = 8;
    ctx.beginPath();
    ctx.arc(c, c, 490, 0, Math.PI * 2);
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(c, c, 360, 0, Math.PI * 2);
    ctx.stroke();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = display(250);
    ctx.fillText(site.initials, c, c + 10);
    },
    undefined,
    1.5,
  );
  return (
    <mesh rotation-x={-Math.PI / 2} position={[0, 0.004, -0.6]}>
      <planeGeometry args={[2.2, 2.2]} />
      <meshStandardMaterial map={tex} transparent roughness={0.6} depthWrite={false} />
    </mesh>
  );
}

function Motto() {
  const tex = useCanvasTexture(2048, 160, (ctx, w, h) => {
    ctx.fillStyle = C.navy;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = display(96);
    ctx.letterSpacing = "14px";
    // Pascal. Squeezed to fit if the line is wider than the wall space.
    const line = "MAN IS BUT A THINKING REED";
    const width = ctx.measureText(line).width;
    ctx.translate(w / 2, h / 2);
    if (width > w * 0.96) ctx.scale((w * 0.96) / width, 1);
    ctx.fillText(line, 0, 0);
  });
  return (
    <mesh position={[0, 2.86, ROOM.BACK + 0.012]}>
      <planeGeometry args={[4.2, 0.33]} />
      {/* no depth write, so the cove glow behind still shows through around the letters */}
      <meshStandardMaterial map={tex} transparent roughness={0.9} depthWrite={false} />
    </mesh>
  );
}

/**
 * The wall and ceiling detail modules, modelled in Blender (wall-details.glb):
 * a slat, felt backing, oak rail, cove light, ceiling slot light and speaker.
 * Wall modules are 1 m long in the Wall's frame and get stretched along it;
 * ceiling modules hang just below the ceiling plane. The light strips glow unlit.
 */
function useWallDetails(oak?: Texture) {
  const object = useModel("wall-details.glb", (_, mat) => {
    if (mat.name === "Glow") return new MeshBasicMaterial({ color: new Color(1.08, 1.06, 1.0), toneMapped: false });
    if (mat.name === "Diffuser") return new MeshBasicMaterial({ color: new Color(1.05, 1.06, 1.1), toneMapped: false });
    if (mat.name === "Oak" && oak) return new MeshStandardMaterial({ map: oak, roughness: 0.45 });
  });
  return (name: string) => object.getObjectByName(name) as Mesh;
}
preloadModel("wall-details.glb");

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
function WallModules({ length, oak }: { length: number; oak: Texture }) {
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
}: {
  /** Names the plaster mesh, so its baked lighting can find it. */
  name: string;
  light: Texture;
  length: number;
  position: [number, number, number];
  rotation?: [number, number, number];
}) {
  const { H } = ROOM;
  const plaster = usePlasterTexture(C.wall, [Math.max(1, length / 3), 1.2]);
  const oak = useWoodTexture(C.wood, [length / 2, 0.2], 5);
  const glow = useGlowTexture();
  return (
    <group position={position} rotation={rotation}>
      <mesh name={`shell-wall-${name}`} position={[0, H / 2, 0]}>
        <planeGeometry args={[length, H]} />
        <meshBasicMaterial map={plaster} lightMap={light} lightMapIntensity={lightmapIntensity(`shell-wall-${name}` as LightmapName)} />
      </mesh>
      {/* slats on felt, oak rail and cove light: modelled in Blender */}
      <Suspense fallback={null}>
        <WallModules length={length} oak={oak} />
      </Suspense>
      {/* the cove light's wash down the wall */}
      <mesh position={[0, H - 0.6, 0.01]}>
        <planeGeometry args={[length, 1.2]} />
        <meshBasicMaterial map={glow} color="#fff1dc" transparent opacity={0.1} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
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
      <Suspense fallback={null}>
        <CeilingModules />
      </Suspense>
      {SLOT_X.map((x) => (
        <group key={x} position={[x, ROOM.H - 0.005, -1.8]}>
          {/* light spilling onto the ceiling tiles either side of the slot */}
          {[-1, 1].map((side) => (
            <mesh key={side} rotation-x={Math.PI / 2} rotation-z={side * (Math.PI / 2)} position={[side * 0.42, -0.002, 0]}>
              <planeGeometry args={[5.6, 0.6]} />
              <meshBasicMaterial map={glow} color="#dfe6ff" transparent opacity={0.16} blending={AdditiveBlending} depthWrite={false} />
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
  const plaster = usePlasterTexture(C.wall, [0.5, 0.4]);
  // 60cm acoustic ceiling tiles
  const ceilingTiles = useCanvasTexture(
    256,
    256,
    (ctx, w, h) => {
      ctx.fillStyle = "#5a6482";
      ctx.fillRect(0, 0, w, h);
      const r = rng(5);
      for (let i = 0; i < 1500; i++) {
        ctx.fillStyle = `rgba(0,0,0,${r() * 0.12})`;
        ctx.fillRect(r() * w, r() * h, 2, 2);
      }
      ctx.strokeStyle = "#2a3046";
      ctx.lineWidth = 6;
      ctx.strokeRect(0, 0, w, h);
    },
    [(HALF * 2) / 0.6, depth / 0.6],
  );

  const lm = useLightmaps();
  return (
    <group>
      <Floor light={lm["shell-floor"]} />
      <Crest />

      {/* Back wall, split around the tunnel */}
      <Wall name="back-left" light={lm["shell-wall-back-left"]} length={leftW} position={[-HALF + leftW / 2, 0, BACK]} />
      <Wall name="back-right" light={lm["shell-wall-back-right"]} length={rightW} position={[HALF - rightW / 2, 0, BACK]} />
      <mesh position={[TUNNEL.x, TUNNEL.height + (H - TUNNEL.height) / 2, BACK]}>
        <planeGeometry args={[TUNNEL.width, H - TUNNEL.height]} />
        <meshStandardMaterial map={plaster} roughness={0.95} />
      </mesh>
      {/* Side walls */}
      <Wall name="left" light={lm["shell-wall-left"]} length={depth} position={[-HALF, 0, midZ]} rotation={[0, Math.PI / 2, 0]} />
      <Wall name="right" light={lm["shell-wall-right"]} length={depth} position={[HALF, 0, midZ]} rotation={[0, -Math.PI / 2, 0]} />
      {/* Ceiling */}
      <mesh name="shell-ceiling" rotation-x={Math.PI / 2} position={[0, H, midZ]}>
        <planeGeometry args={[HALF * 2, depth]} />
        <meshBasicMaterial map={ceilingTiles} lightMap={lm["shell-ceiling"]} lightMapIntensity={lightmapIntensity("shell-ceiling")} />
      </mesh>
      <CeilingLights />
      <Motto />
    </group>
  );
}
