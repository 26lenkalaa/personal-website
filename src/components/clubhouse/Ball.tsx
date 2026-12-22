"use client";

import { Html, useCursor } from "@react-three/drei";
import { useFrame, type ThreeEvent } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CanvasTexture,
  Quaternion,
  Vector3,
  type Group,
  type Mesh,
  type MeshBasicMaterial,
} from "three";
import { MiniBall } from "./Props";
import { KICK_BALL } from "@/lib/events";

const R = 0.17;
// The front edge stops well short of the camera: past z≈2.3 the floor drops
// out of the bottom of the home view, which is how the ball used to vanish.
const BOUNDS = { minX: -4.1, maxX: 4.1, minZ: -3.9, maxZ: 1.9 };
// Keep the ball this far inside the screen edges (normalized device coords).
const EDGE = 0.9;
const START = new Vector3(1.1, R, -0.3);

const axis = new Vector3();
const spin = new Quaternion();
const up = new Vector3(0, 1, 0);
const ndc = new Vector3();

/** A soft round shadow, drawn once and shared. */
function useBlobTexture() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d")!;
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, "rgba(0,0,0,0.55)");
    g.addColorStop(0.5, "rgba(0,0,0,0.3)");
    g.addColorStop(1, "rgba(0,0,0,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new CanvasTexture(c);
  }, []);
}

/** A ball you can kick around the room. Tiny hand-rolled physics, no library. */
export function Ball() {
  const ref = useRef<Group>(null);
  const spinRef = useRef<Group>(null);
  const shadowRef = useRef<Mesh>(null);
  const vel = useRef(new Vector3());
  const blob = useBlobTexture();
  const [hovered, setHovered] = useState(false);
  const [kicked, setKicked] = useState(false);
  useCursor(hovered);

  // Push the ball along `dir` (on the floor), plus a bit of lift.
  const launch = (dir: Vector3) => {
    if (dir.lengthSq() < 1e-6) dir.set(Math.random() - 0.5, 0, -1);
    dir.setY(0).normalize();
    vel.current
      .addScaledVector(dir, 5 + Math.random() * 2)
      .setY(2.5 + Math.random() * 1.5);
    setKicked(true);
  };
  const kick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (!ref.current) return;
    // away from where you clicked
    launch(ref.current.position.clone().sub(e.point));
  };
  // From the keyboard ("Kick the ball"): away from you, into the room, a little to one side.
  useEffect(() => {
    const onKick = () => launch(new Vector3(Math.random() - 0.5, 0, -1));
    window.addEventListener(KICK_BALL, onKick);
    return () => window.removeEventListener(KICK_BALL, onKick);
  }, []);

  useFrame(({ camera }, delta) => {
    const g = ref.current;
    const s = spinRef.current;
    const sh = shadowRef.current;
    if (!g || !s || !sh) return;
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

    // Bounce off the sides and bottom of the screen too, so a hard kick can't
    // carry the ball out of view. Only while it is on screen to begin with.
    ndc.copy(p).project(camera);
    const onScreen = ndc.z < 1 && Math.abs(ndc.x) < 1 && Math.abs(ndc.y) < 1;
    if (onScreen) {
      if ((ndc.x > EDGE && v.x > 0) || (ndc.x < -EDGE && v.x < 0)) v.x *= -0.7;
      if (ndc.y < -EDGE && v.z > 0) v.z *= -0.7;
    }

    // The shadow stays on the floor under the ball, fading and spreading as it rises.
    const h = p.y - R;
    sh.position.set(p.x, 0.012, p.z);
    sh.scale.setScalar(1 + h * 0.8);
    (sh.material as MeshBasicMaterial).opacity = Math.max(0, 1 - h * 0.9);

    // Roll around the axis perpendicular to travel.
    const speed = Math.hypot(v.x, v.z);
    if (speed > 1e-3) {
      axis.set(v.x, 0, v.z).normalize().cross(up).negate();
      spin.setFromAxisAngle(axis, (speed * dt) / R);
      s.quaternion.premultiply(spin);
    }
  });

  return (
    <>
      <mesh
        ref={shadowRef}
        rotation-x={-Math.PI / 2}
        position={[START.x, 0.012, START.z]}
        raycast={() => null}
        renderOrder={1}
      >
        <planeGeometry args={[R * 2.6, R * 2.6]} />
        <meshBasicMaterial map={blob} transparent depthWrite={false} />
      </mesh>
      <group ref={ref} name="dynamic-ball" position={START} userData={{ noContactShadow: true }}>
        <group
          ref={spinRef}
          onPointerOver={(e) => {
            e.stopPropagation();
            setHovered(true);
          }}
          onPointerOut={() => setHovered(false)}
          onClick={kick}
        >
          <MiniBall radius={R} castShadow={false} />
        </group>
        <Html
          position={[0, R + 0.25, 0]}
          center
          style={{ pointerEvents: "none" }}
        >
          <div
            className={`whitespace-nowrap rounded-[3px] bg-lily px-3 py-1 text-sm font-semibold text-navy shadow-lg transition ${
              hovered && !kicked ? "opacity-100" : "opacity-0"
            }`}
          >
            Kick me
          </div>
        </Html>
      </group>
    </>
  );
}
