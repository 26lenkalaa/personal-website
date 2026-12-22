"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { DataTexture, LinearMipmapLinearFilter, MeshStandardMaterial, RepeatWrapping, type Group, type Mesh, type Object3D, type Texture } from "three";
import { isSoftwareRenderer } from "@/lib/renderTier";
import { C, useCanvasTexture } from "./helpers";
import { ROOM } from "./Room";
import { preloadModel, useModel } from "./useModel";
import { assetUrl } from "@/lib/assets";
import { useGLB } from "./loaders";
import { Optional } from "./Optional";

/**
 * The match ball, modelled in Blender (blender/ball_v2.py, public/models/ball.glb):
 * 20 thermally bonded panels with recessed seams, an original navy-and-gold
 * swirl graphic and a dimpled finish. A plain sphere stands in for
 * the moment it takes to load.
 */
export function MiniBall({ radius = 0.11, castShadow = true }: { radius?: number; castShadow?: boolean }) {
  return (
    <Optional
      fallback={
        <mesh castShadow={castShadow}>
          <sphereGeometry args={[radius, 32, 24]} />
          <meshStandardMaterial color={C.lily} roughness={0.45} />
        </mesh>
      }
    >
      <BallModel radius={radius} castShadow={castShadow} />
    </Optional>
  );
}

/**
 * The ball's dimpled finish as a normal map: the same hex lattice of shallow
 * cups blender/ball_v2.py bakes into the model (8 x 8 per tile, laid out the
 * same way), at twice the resolution. The model's own 128 px tile gave
 * each dimple 16 px, which showed as faceted, pixelated cups up close.
 */
let dimples: DataTexture | null = null;
function dimpleNormals() {
  if (dimples) return dimples;
  const N = 256;
  const SPACING = 0.03;
  const ROW = (SPACING * Math.sqrt(3)) / 2;
  const W = 8 * SPACING;
  const H = 8 * ROW;
  const rr = SPACING * 0.42;
  const height = new Float32Array(N * N);
  // rows as Blender stores them, from the bottom of the image up
  for (let yb = 0; yb < N; yb++) {
    const py = ((yb + 0.5) / N) * H;
    const r0 = Math.floor(py / ROW - 0.5);
    for (let xb = 0; xb < N; xb++) {
      const px = ((xb + 0.5) / N) * W;
      let h = 0;
      for (let r = r0 - 1; r <= r0 + 2; r++) {
        const cy = (r + 0.5) * ROW;
        const shift = 0.5 * (((r % 2) + 2) % 2);
        const c0 = Math.floor(px / SPACING - shift);
        for (let c = c0 - 1; c <= c0 + 2; c++) {
          const cx = (c + shift) * SPACING;
          const q = ((px - cx) ** 2 + (py - cy) ** 2) / rr ** 2;
          if (q < 1) h -= (1 - q) ** 2;
        }
      }
      height[yb * N + xb] = h;
    }
  }
  const k = 0.0012; // cup depth in ball units, as modelled
  const data = new Uint8Array(N * N * 4);
  for (let yb = 0; yb < N; yb++) {
    for (let xb = 0; xb < N; xb++) {
      const at = (x: number, y: number) => height[((y + N) % N) * N + ((x + N) % N)];
      const gx = (at(xb + 1, yb) - at(xb - 1, yb)) / (2 * (W / N));
      const gy = (at(xb, yb + 1) - at(xb, yb - 1)) / (2 * (H / N));
      const nx = -gx * k, ny = -gy * k;
      const len = Math.hypot(nx, ny, 1);
      // written top row first, as the model's PNG has them
      const o = ((N - 1 - yb) * N + xb) * 4;
      data[o] = Math.round((nx / len * 0.5 + 0.5) * 255);
      data[o + 1] = Math.round((ny / len * 0.5 + 0.5) * 255);
      data[o + 2] = Math.round((1 / len * 0.5 + 0.5) * 255);
      data[o + 3] = 255;
    }
  }
  dimples = new DataTexture(data, N, N);
  dimples.wrapS = dimples.wrapT = RepeatWrapping;
  dimples.minFilter = LinearMipmapLinearFilter;
  dimples.generateMipmaps = true;
  dimples.anisotropy = 8;
  dimples.needsUpdate = true;
  return dimples;
}

// The ball's finishes, tuned once (both balls share the model's materials).
const tuned = new WeakSet<object>();
function tuneBall(mat: MeshStandardMaterial) {
  if (tuned.has(mat)) return;
  tuned.add(mat);
  // the sharper dimples (not without a GPU, where they'd only cost time)
  if (mat.normalMap && !isSoftwareRenderer()) mat.normalMap = dimpleNormals();
  // The ball rests right under the room's main spotlight, where a near-white
  // panel came out several times brighter than the tone mapping can show:
  // the whole lit side clipped to one flat cream, no roundness, no dimples.
  // This much darker white still reads as white there (and as a shaded white
  // away from it), with its dimples and the curve of each panel showing. A
  // touch more satin too, so the light makes a soft highlight, not a hot spot.
  if (mat.name === "Ball white") {
    mat.color.setRGB(0.3, 0.305, 0.315);
    mat.roughness = 0.36;
  }
  // the bonded seams sit in a groove, so they read as dark lines between the
  // panels (under that light their pale grey read as bright white piping)
  if (mat.name === "Ball seam") mat.color.setRGB(0.055, 0.058, 0.064);
}

function BallModel({ radius, castShadow }: { radius: number; castShadow: boolean }) {
  const { scene } = useGLB(assetUrl("/models/ball.glb"));
  const object = useMemo(() => {
    const o = scene.clone(true);
    o.traverse((m: Object3D) => {
      const mesh = m as Mesh;
      if (!mesh.isMesh) return;
      mesh.castShadow = castShadow;
      tuneBall(mesh.material as MeshStandardMaterial);
    });
    return o;
  }, [scene, castShadow]);
  return <primitive object={object} scale={radius} />;
}

useGLB.preload(assetUrl("/models/ball.glb"));



function Clock({ position }: { position: [number, number, number] }) {
  const face = useCanvasTexture(256, 256, (ctx, w) => {
    const c = w / 2;
    ctx.fillStyle = C.lily;
    ctx.beginPath();
    ctx.arc(c, c, 124, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = C.navy;
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      ctx.save();
      ctx.translate(c + Math.sin(a) * 100, c - Math.cos(a) * 100);
      ctx.rotate(a);
      ctx.fillRect(-3, -10, 6, i % 3 ? 12 : 20);
      ctx.restore();
    }
  });
  const hour = useRef<Group>(null);
  const minute = useRef<Group>(null);
  const second = useRef<Group>(null);
  // the visitor's own local time; the second hand sweeps smoothly, like a stadium clock
  useFrame(() => {
    const d = new Date();
    const secs = d.getSeconds() + d.getMilliseconds() / 1000;
    if (second.current) second.current.rotation.z = -(secs / 60) * Math.PI * 2;
    if (minute.current) minute.current.rotation.z = -((d.getMinutes() + secs / 60) / 60) * Math.PI * 2;
    if (hour.current) hour.current.rotation.z = -(((d.getHours() % 12) + d.getMinutes() / 60) / 12) * Math.PI * 2;
  });
  return (
    <group position={position}>
      {/* case, trim and dial modelled in Blender; the dial keeps its drawn face */}
      <Optional>
        <ClockModel face={face} />
      </Optional>
      <group ref={hour} position={[0, 0, 0.03]}>
        <mesh position={[0, 0.06, 0]}>
          <boxGeometry args={[0.018, 0.13, 0.005]} />
          <meshStandardMaterial color={C.navy} />
        </mesh>
      </group>
      <group ref={minute} position={[0, 0, 0.034]}>
        <mesh position={[0, 0.085, 0]}>
          <boxGeometry args={[0.012, 0.18, 0.005]} />
          <meshStandardMaterial color={C.navy} />
        </mesh>
      </group>
      <group ref={second} position={[0, 0, 0.038]}>
        {/* a fine gold hand with a short counterweight tail */}
        <mesh position={[0, 0.07, 0]}>
          <boxGeometry args={[0.004, 0.2, 0.003]} />
          <meshStandardMaterial color={C.gold} metalness={0.8} roughness={0.35} />
        </mesh>
        <mesh rotation-x={Math.PI / 2}>
          <cylinderGeometry args={[0.009, 0.009, 0.006, 16]} />
          <meshStandardMaterial color={C.gold} metalness={0.8} roughness={0.35} />
        </mesh>
      </group>
    </group>
  );
}

function ClockModel({ face }: { face: Texture }) {
  const object = useModel("clock.glb", (mesh, mat) => {
    if (mesh.name === "Glass") return null; // the cover dims the dial
    if (mesh.name !== "Face") return;
    const dial = face.clone();
    dial.flipY = false; // glTF UVs
    dial.needsUpdate = true;
    return new MeshStandardMaterial({ map: dial, roughness: mat.roughness });
  });
  return <primitive object={object} />;
}
preloadModel("clock.glb");

/** Everything that makes the room feel lived-in. */
export function Props() {
  return (
    <>
      {/* on the back wall above the trophy cabinet, like a dressing-room clock over a
          doorway: about 37 cm across, clear of the soffit above and the sign below */}
      <group position={[3.75, 2.86, ROOM.BACK + 0.03]} scale={0.72}>
        <Clock position={[0, 0, 0]} />
      </group>
    </>
  );
}

