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
  useFrame(() => {
    const d = new Date();
    if (minute.current) minute.current.rotation.z = -((d.getMinutes() + d.getSeconds() / 60) / 60) * Math.PI * 2;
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
  const { HALF } = ROOM;
  return (
    <>
      {/* the TV took the spot above the cabinet, so the clock sits over the bookshelf */}
      <group position={[-HALF + 0.03, 2.8, -2.2]} rotation-y={Math.PI / 2}>
        <Clock position={[0, 0, 0]} />
      </group>
    </>
  );
}

