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
import { playCue } from "@/lib/sound";
import { KICK_BALL } from "@/lib/events";
import { useRoomReady } from "@/lib/roomReady";

// A real size-5 ball (22 cm across): the old, half-again-bigger one read as a toy.
const R = 0.11;
// The front edge stops well short of the camera: past z≈2.3 the floor drops
// out of the bottom of the home view, which is how the ball used to vanish.
const BOUNDS = { minX: -4.1, maxX: 4.1, minZ: -3.9, maxZ: 1.9 };
// Keep the ball this far inside the screen edges (normalized device coords).
const EDGE = 0.9;
// On the carpet inside the woven centre circle, in front of the crest's right
// flank (clear of the crest itself, so the two don't merge into one shape).
const START = new Vector3(1.2, R, 0.35);
// The room's main overhead light (Scene.tsx), which throws the ball's shadow.
const KEY = new Vector3(0, 3.3, 1.2);

const axis = new Vector3();
const spin = new Quaternion();
const up = new Vector3(0, 1, 0);
const ndc = new Vector3();

/** A soft round shadow with the given darkness at its centre, middle and edge, drawn once. */
function useShadowTexture(stops: [number, number][]) {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const ctx = c.getContext("2d")!;
    const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    for (const [at, a] of stops) g.addColorStop(at, `rgba(0,0,0,${a})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 128, 128);
    return new CanvasTexture(c);
  }, [stops]);
}
// Darkness from the centre out. The ground shadow is nearly black where the
// ball touches and spreads well past its sides: from the room's low camera
// the floor behind the ball is hidden, so the shadow reads at its sides and front.
const GROUND: [number, number][] = [[0, 1], [0.14, 0.95], [0.32, 0.65], [0.55, 0.3], [0.8, 0.08], [1, 0]];
const CAST: [number, number][] = [[0, 0.75], [0.45, 0.45], [0.8, 0.12], [1, 0]];

/** Shading for the ball's own underside, which the floor beneath it is too dark to light: opaque at the bottom, clear by the middle. */
function useUndersideTexture() {
  return useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 4;
    c.height = 64;
    const ctx = c.getContext("2d")!;
    // the sphere's v runs from the bottom (0) to the top (1), the canvas from top to bottom
    const g = ctx.createLinearGradient(0, 0, 0, 64);
    g.addColorStop(0, "#000");
    g.addColorStop(0.5, "#000");
    g.addColorStop(0.65, "rgb(46,46,46)");
    g.addColorStop(0.8, "rgb(140,140,140)");
    g.addColorStop(1, "rgb(205,205,205)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 4, 64);
    return new CanvasTexture(c);
  }, []);
}

/** A ball you can kick around the room. Tiny hand-rolled physics, no library. */
export function Ball() {
  const ref = useRef<Group>(null);
  const spinRef = useRef<Group>(null);
  const groundRef = useRef<Mesh>(null);
  const castRef = useRef<Mesh>(null);
  const undersideRef = useRef<Mesh>(null);
  const vel = useRef(new Vector3());
  // What settles it on the carpet: a shadow right under it, nearly black
  // where it touches (no light gets in there), the softer one the overhead
  // light casts, thrown a little away from the light and stretched the way
  // it falls, and its own underside in shade.
  const ground = useShadowTexture(GROUND);
  const cast = useShadowTexture(CAST);
  const underside = useUndersideTexture();
  const [hovered, setHovered] = useState(false);
  const [kicked, setKicked] = useState(false);
  const roomReady = useRoomReady();
  useCursor(hovered);

  // Push the ball along `dir` (on the floor), plus a bit of lift.
  const launch = (dir: Vector3) => {
    if (dir.lengthSq() < 1e-6) dir.set(Math.random() - 0.5, 0, -1);
    dir.setY(0).normalize();
    vel.current
      .addScaledVector(dir, 5 + Math.random() * 2)
      .setY(2.5 + Math.random() * 1.5);
    setKicked(true);
    playCue("kick");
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
    const sc = groundRef.current;
    const sh = castRef.current;
    const su = undersideRef.current;
    if (!g || !s || !sc || !sh || !su) return;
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

    // The shadows stay on the floor under the ball, spreading and fading as it rises.
    const h = p.y - R;
    sc.position.set(p.x, 0.013, p.z);
    sc.scale.setScalar(1 + h * 1.5);
    (sc.material as MeshBasicMaterial).opacity = Math.max(0, 1 - h * 3) * 0.9;
    (su.material as MeshBasicMaterial).opacity = Math.max(0, 1 - h * 4) * 0.8;
    // where the light's ray through the ball's centre meets the floor, turned to fall away from it
    const k = p.y / (KEY.y - p.y);
    sh.position.set(p.x + (p.x - KEY.x) * k, 0.012, p.z + (p.z - KEY.z) * k);
    sh.rotation.z = Math.atan2(-(p.x - KEY.x), -(p.z - KEY.z));
    sh.scale.setScalar(1 + h * 0.8);
    (sh.material as MeshBasicMaterial).opacity = Math.max(0, 1 - h * 0.9) * 0.7;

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
      <mesh ref={castRef} rotation-x={-Math.PI / 2} position={[START.x, 0.012, START.z]} raycast={() => null} renderOrder={1}>
        {/* longer away from the light: it falls on the floor at a slant */}
        <planeGeometry args={[R * 3.2, R * 3.9]} />
        <meshBasicMaterial map={cast} transparent depthWrite={false} />
      </mesh>
      <mesh ref={groundRef} rotation-x={-Math.PI / 2} position={[START.x, 0.013, START.z]} raycast={() => null} renderOrder={1}>
        <planeGeometry args={[R * 5, R * 5]} />
        <meshBasicMaterial map={ground} transparent depthWrite={false} />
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
          {/* an invisible shell round it, the one thing the pointer hits: over
              the model's own panels, hover went off and on at every seam
              between them, and the "Kick me" label and the cursor flickered */}
          <mesh>
            <sphereGeometry args={[R * 1.04, 16, 12]} />
            <meshBasicMaterial transparent opacity={0} depthWrite={false} colorWrite={false} />
          </mesh>
        </group>
        {/* the underside's shade stays underneath while the ball rolls */}
        <mesh ref={undersideRef} raycast={() => null} renderOrder={2}>
          <sphereGeometry args={[R * 1.012, 32, 16]} />
          <meshBasicMaterial color="#000" alphaMap={underside} transparent opacity={0.8} depthWrite={false} />
        </mesh>
        {/* Mounted once the room is ready, like the hover labels (Hotspot.tsx).
            Mounted with the room's first frame, it was placed before the canvas
            was listening for the pointer and then moved; on a second visit to
            the room (models cached) that move left its old copy to be removed
            twice, and leaving for the simple view threw "removeChild". */}
        {roomReady && (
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
        )}
      </group>
    </>
  );
}
