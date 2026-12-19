"use client";

import { Html, useCursor } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useMemo, useRef, useState } from "react";
import { Quaternion, Vector3, type Group } from "three";
import { C } from "./helpers";

const R = 0.17;
const BOUNDS = { minX: -5.3, maxX: 5.6, minZ: -3.55, maxZ: 6 };
const START = new Vector3(1.4, R, 1.6);

const axis = new Vector3();
const spin = new Quaternion();
const up = new Vector3(0, 1, 0);

/** The 12 pentagon centers of a classic ball sit on the vertices of an icosahedron. */
function usePentagons() {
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
      return { pos: dir.multiplyScalar(R * 1.002), q };
    });
  }, []);
}

/** A ball you can kick around the room. Tiny hand-rolled physics, no library. */
export function Ball() {
  const ref = useRef<Group>(null);
  const spinRef = useRef<Group>(null);
  const vel = useRef(new Vector3());
  const [hovered, setHovered] = useState(false);
  const [kicked, setKicked] = useState(false);
  const pentagons = usePentagons();
  useCursor(hovered);

  const kick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (!ref.current) return;
    // Push away from where you clicked, plus a bit of lift.
    const dir = ref.current.position.clone().sub(e.point).setY(0);
    if (dir.lengthSq() < 1e-6) dir.set(Math.random() - 0.5, 0, -1);
    dir.normalize();
    vel.current.addScaledVector(dir, 5 + Math.random() * 2).setY(2.5 + Math.random() * 1.5);
    setKicked(true);
  };

  useFrame((_, delta) => {
    const g = ref.current;
    const s = spinRef.current;
    if (!g || !s) return;
    const dt = Math.min(delta, 1 / 30);
    const p = g.position;
    const v = vel.current;

    v.y -= 9.8 * dt;
    p.addScaledVector(v, dt);

    if (p.y <= R) {
      p.y = R;
      v.y = Math.abs(v.y) > 0.6 ? -v.y * 0.55 : 0;
      const friction = Math.exp(-1.4 * dt);
      v.x *= friction;
      v.z *= friction;
    }
    if (p.x < BOUNDS.minX || p.x > BOUNDS.maxX) {
      p.x = Math.min(Math.max(p.x, BOUNDS.minX), BOUNDS.maxX);
      v.x *= -0.7;
    }
    if (p.z < BOUNDS.minZ || p.z > BOUNDS.maxZ) {
      p.z = Math.min(Math.max(p.z, BOUNDS.minZ), BOUNDS.maxZ);
      v.z *= -0.7;
    }

    // Roll: rotate around the axis perpendicular to travel.
    const speed = Math.hypot(v.x, v.z);
    if (speed > 1e-3) {
      axis.set(v.x, 0, v.z).normalize().cross(up).negate();
      spin.setFromAxisAngle(axis, (speed * dt) / R);
      s.quaternion.premultiply(spin);
    }
  });

  return (
    <group ref={ref} position={START}>
      <group
        ref={spinRef}
        onPointerOver={(e) => {
          e.stopPropagation();
          setHovered(true);
        }}
        onPointerOut={() => setHovered(false)}
        onClick={kick}
      >
        <mesh castShadow>
          <sphereGeometry args={[R, 48, 32]} />
          <meshStandardMaterial color={C.chalk} roughness={0.45} />
        </mesh>
        {pentagons.map(({ pos, q }, i) => (
          <mesh key={i} position={pos} quaternion={q}>
            <circleGeometry args={[R * 0.33, 5]} />
            <meshStandardMaterial
              color="#0f1218"
              roughness={0.5}
              polygonOffset
              polygonOffsetFactor={-2}
            />
          </mesh>
        ))}
      </group>
      {hovered && !kicked && (
        <Html position={[0, R + 0.25, 0]} center style={{ pointerEvents: "none" }}>
          <div className="whitespace-nowrap rounded-full bg-kit px-3 py-1 font-display text-sm uppercase tracking-wide text-chalk">
            Kick me
          </div>
        </Html>
      )}
    </group>
  );
}
