"use client";

import { RoundedBox, Sparkles } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { DoubleSide, Quaternion, Vector2, Vector3, type Group } from "three";
import { site } from "@/content/site";
import { C, display, useCanvasTexture } from "./helpers";
import { ROOM, TUNNEL } from "./Room";
import { Shirt } from "./Shirt";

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

export function MiniBall({ radius = 0.11 }: { radius?: number }) {
  const pentagons = usePentagons(radius);
  return (
    <group>
      <mesh castShadow>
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

function BallBag({ position }: { position: [number, number, number] }) {
  const balls: [number, number, number][] = [
    [-0.12, 0.12, 0.05], [0.12, 0.12, -0.04], [0, 0.12, 0.15], [0.02, 0.12, -0.16],
    [-0.06, 0.33, -0.02], [0.1, 0.32, 0.08], [-0.1, 0.5, 0.08],
  ];
  return (
    <group position={position}>
      {balls.map((p, i) => (
        <group key={i} position={p} rotation={[i, i * 2, 0]}>
          <MiniBall radius={0.11} />
        </group>
      ))}
      {/* net */}
      <mesh position={[0, 0.32, 0]}>
        <cylinderGeometry args={[0.24, 0.3, 0.64, 14, 6, true]} />
        <meshBasicMaterial color={C.lily} wireframe transparent opacity={0.35} />
      </mesh>
      <mesh position={[0, 0.66, 0]} rotation-x={Math.PI / 2}>
        <torusGeometry args={[0.24, 0.012, 8, 24]} />
        <meshStandardMaterial color={C.navy} />
      </mesh>
    </group>
  );
}

// Saucer-style marker cone: a low dome with a hole in the top.
const SAUCER = [
  [0.105, 0], [0.104, 0.006], [0.092, 0.012], [0.06, 0.034], [0.032, 0.05], [0.026, 0.052], [0.026, 0.046],
  [0.056, 0.03], [0.088, 0.009], [0.1, 0.003], [0.105, 0],
].map(([x, y]) => new Vector2(x, y));

// Tall agility cone: a slim body that flares at the bottom.
const TALL = [
  [0.0, 0.36], [0.012, 0.36], [0.016, 0.35], [0.06, 0.05], [0.07, 0.02], [0.07, 0.0],
].map(([x, y]) => new Vector2(x, y));

function Cones({ position }: { position: [number, number, number] }) {
  const plastic = { roughness: 0.55, metalness: 0, side: DoubleSide };
  return (
    <group position={position}>
      {/* a stack of marker discs */}
      {Array.from({ length: 9 }, (_, i) => (
        <mesh key={i} position={[0, i * 0.012, 0]} rotation-y={i * 0.7} castShadow receiveShadow>
          <latheGeometry args={[SAUCER, 40]} />
          <meshStandardMaterial color={i % 3 === 0 ? "#e9edf3" : "#3f6fd0"} {...plastic} />
        </mesh>
      ))}
      {/* a couple laid out, as if mid-drill */}
      {[
        [0.55, 0.25],
        [1.05, -0.05],
      ].map(([x, z]) => (
        <mesh key={x} position={[x, 0, z]} castShadow receiveShadow>
          <latheGeometry args={[SAUCER, 40]} />
          <meshStandardMaterial color="#3f6fd0" {...plastic} />
        </mesh>
      ))}
      {/* tall agility cones on square bases */}
      {[
        [-0.45, 0.15],
        [-0.3, -0.35],
      ].map(([x, z], i) => (
        <group key={i} position={[x, 0, z]} rotation-y={i * 0.6}>
          <RoundedBox args={[0.17, 0.018, 0.17]} radius={0.008} position={[0, 0.009, 0]} castShadow receiveShadow>
            <meshStandardMaterial color="#1c2850" roughness={0.6} />
          </RoundedBox>
          <mesh position={[0, 0.018, 0]} castShadow>
            <latheGeometry args={[TALL, 40]} />
            <meshStandardMaterial color="#e9edf3" {...plastic} />
          </mesh>
          {/* reflective band */}
          <mesh position={[0, 0.2, 0]}>
            <cylinderGeometry args={[0.035, 0.044, 0.05, 32, 1, true]} />
            <meshStandardMaterial color="#3f6fd0" roughness={0.4} side={DoubleSide} />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function Bottles({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.06, 0]} castShadow>
        <boxGeometry args={[0.42, 0.12, 0.28]} />
        <meshStandardMaterial color={C.navyDeep} roughness={0.6} />
      </mesh>
      {[-0.14, 0, 0.14].map((x) =>
        [-0.07, 0.07].map((z) => (
          <group key={`${x}${z}`} position={[x, 0.2, z]}>
            <mesh>
              <cylinderGeometry args={[0.035, 0.035, 0.2, 16]} />
              <meshStandardMaterial color={C.lily} roughness={0.3} transparent opacity={0.85} />
            </mesh>
            <mesh position={[0, 0.115, 0]}>
              <cylinderGeometry args={[0.02, 0.03, 0.04, 12]} />
              <meshStandardMaterial color={C.navy} />
            </mesh>
          </group>
        )),
      )}
    </group>
  );
}

function Towels({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      {[0, 1, 2].map((i) => (
        <RoundedBox key={i} args={[0.36, 0.07, 0.3]} radius={0.03} position={[0, 0.035 + i * 0.07, 0]} rotation-y={i * 0.08}>
          <meshStandardMaterial color={i === 1 ? C.navySoft : C.lily} roughness={1} />
        </RoundedBox>
      ))}
    </group>
  );
}

function PhysioTable({ position, rotation }: { position: [number, number, number]; rotation: number }) {
  return (
    <group position={position} rotation-y={rotation}>
      <RoundedBox args={[0.7, 0.12, 1.9]} radius={0.05} position={[0, 0.75, 0]} castShadow receiveShadow>
        <meshStandardMaterial color={C.navy} roughness={0.5} />
      </RoundedBox>
      {[-0.28, 0.28].map((x) =>
        [-0.8, 0.8].map((z) => (
          <mesh key={`${x}${z}`} position={[x, 0.35, z]} castShadow>
            <cylinderGeometry args={[0.025, 0.025, 0.7, 10]} />
            <meshStandardMaterial color={C.steel} metalness={0.8} roughness={0.3} />
          </mesh>
        )),
      )}
      <RoundedBox args={[0.5, 0.08, 0.3]} radius={0.03} position={[0, 0.85, -0.7]}>
        <meshStandardMaterial color={C.lily} roughness={1} />
      </RoundedBox>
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

function FramedShirt({
  position,
  rotation,
  number,
  name,
}: {
  position: [number, number, number];
  rotation: number;
  number: number;
  name?: string;
}) {
  return (
    <group position={position} rotation-y={rotation}>
      <mesh>
        <boxGeometry args={[0.95, 1.05, 0.05]} />
        <meshStandardMaterial color={C.navyDeep} roughness={0.5} />
      </mesh>
      <mesh position={[0, 0, 0.026]}>
        <planeGeometry args={[0.85, 0.95]} />
        <meshStandardMaterial color={C.navySoft} roughness={0.9} />
      </mesh>
      <group position={[0, 0, 0.03]}>
        <Shirt number={number} name={name} width={0.6} />
      </group>
      <mesh position={[0, 0, 0.04]}>
        <planeGeometry args={[0.85, 0.95]} />
        <meshStandardMaterial color="#ffffff" transparent opacity={0.06} roughness={0} />
      </mesh>
    </group>
  );
}

function Plant({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <mesh position={[0, 0.25, 0]} castShadow>
        <cylinderGeometry args={[0.22, 0.17, 0.5, 24]} />
        <meshStandardMaterial color={C.navy} roughness={0.6} />
      </mesh>
      {Array.from({ length: 9 }, (_, i) => (
        <mesh
          key={i}
          position={[Math.cos(i * 0.7) * 0.12, 0.75 + (i % 3) * 0.18, Math.sin(i * 0.7) * 0.12]}
          rotation={[Math.cos(i) * 0.7, i, Math.sin(i * 1.7) * 0.7]}
          castShadow
        >
          <coneGeometry args={[0.09, 0.55, 5]} />
          <meshStandardMaterial color={i % 2 ? C.grass : "#2a8a4f"} roughness={0.8} flatShading />
        </mesh>
      ))}
    </group>
  );
}

function Sign() {
  // Small backlit sign by the tunnel
  const tex = useCanvasTexture(512, 128, (ctx, w, h) => {
    ctx.fillStyle = C.lily;
    ctx.font = display(64);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.letterSpacing = "10px";
    ctx.fillText("PITCH", w / 2, h / 2 + 2);
  });
  return (
    <mesh position={[TUNNEL.x, 2.9, ROOM.BACK + 0.02]}>
      <planeGeometry args={[0.9, 0.22]} />
      <meshBasicMaterial map={tex} transparent color={[1.1, 1.15, 1.25]} toneMapped={false} />
    </mesh>
  );
}

/** Everything that makes the room feel lived-in. */
export function Props() {
  const { BACK, HALF } = ROOM;
  return (
    <>
      <BallBag position={[4.9, 0, 1.6]} />
      <Cones position={[3.6, 0, 2.6]} />
      <Bottles position={[1.55, 0.51, BACK + 0.88]} />
      <Towels position={[-1.75, 0.51, BACK + 0.88]} />
      <PhysioTable position={[-4.6, 0, 2.4]} rotation={0} />
      {/* the TV took the spot above the cabinet, so the clock sits over the bookshelf */}
      <group position={[-HALF + 0.03, 2.92, -2.9]} rotation-y={Math.PI / 2}>
        <Clock position={[0, 0, 0]} />
      </group>
      <FramedShirt position={[-HALF + 0.04, 1.95, 1.4]} rotation={Math.PI / 2} number={9} />
      <FramedShirt position={[HALF - 0.04, 1.95, 1.4]} rotation={-Math.PI / 2} number={site.number} name={site.name.split(" ").slice(-1)[0]} />
      <Plant position={[HALF - 0.45, 0, 4.4]} />
      <Plant position={[-HALF + 0.45, 0, 4.6]} />
      <Sign />
      {/* dust drifting in the light */}
      <Sparkles count={70} scale={[11, 3.2, 10]} position={[0, 1.7, 0.5]} size={1.6} speed={0.15} opacity={0.35} color="#dbe6ff" />
    </>
  );
}

