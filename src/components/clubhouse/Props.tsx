"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { Quaternion, Vector3, type Group } from "three";
import { C, useCanvasTexture } from "./helpers";
import { ROOM } from "./Room";

/** The 12 pentagon centers of a classic ball sit on the vertices of an icosahedron. */
export function usePentagons(radius: number) {
  return useMemo(() => {
    const t = (1 + Math.sqrt(5)) / 2;
    const raw = [
      [-1, t, 0], [1, t, 0], [-1, -t, 0], [1, -t, 0],
      [0, -1, t], [0, 1, t], [0, -1, -t], [0, 1, -t],
      [t, 0, -1], [t, 0, 1], [-t, 0, -1], [-t, 0, 1],
    ];
    return raw.map(([x, y, z]) => {
      const dir = new Vector3(x, y, z).normalize();
      const q = new Quaternion().setFromUnitVectors(new Vector3(0, 0, 1), dir);
      return { pos: dir.multiplyScalar(radius * 1.002), q };
    });
  }, [radius]);
}

export function MiniBall({ radius = 0.11, castShadow = true }: { radius?: number; castShadow?: boolean }) {
  const pentagons = usePentagons(radius);
  return (
    <group>
      <mesh castShadow={castShadow}>
        <sphereGeometry args={[radius, 32, 24]} />
        <meshStandardMaterial color={C.lily} roughness={0.45} />
      </mesh>
      {pentagons.map(({ pos, q }, i) => (
        <mesh key={i} position={pos} quaternion={q}>
          <circleGeometry args={[radius * 0.33, 5]} />
          <meshStandardMaterial color={C.navy} roughness={0.5} polygonOffset polygonOffsetFactor={-2} />
        </mesh>
      ))}
    </group>
  );
}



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
      <mesh rotation-x={Math.PI / 2}>
        <cylinderGeometry args={[0.26, 0.26, 0.04, 40]} />
        <meshStandardMaterial color={C.navy} />
      </mesh>
      <mesh position={[0, 0, 0.021]}>
        <circleGeometry args={[0.24, 40]} />
        <meshStandardMaterial map={face} />
      </mesh>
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

