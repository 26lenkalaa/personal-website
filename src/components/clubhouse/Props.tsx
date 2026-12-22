"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { MeshStandardMaterial, type Group, type Mesh, type Object3D, type Texture } from "three";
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

function BallModel({ radius, castShadow }: { radius: number; castShadow: boolean }) {
  const { scene } = useGLB(assetUrl("/models/ball.glb"));
  const object = useMemo(() => {
    const o = scene.clone(true);
    o.traverse((m: Object3D) => {
      if ((m as Mesh).isMesh) m.castShadow = castShadow;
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

