"use client";

import { markRoomReady, resetRoomReady } from "@/lib/roomReady";
import { usePath } from "@/lib/usePath";
import { Environment, Lightformer } from "@react-three/drei";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { EffectComposer, SMAA, Vignette } from "@react-three/postprocessing";
import { useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { AgXToneMapping, type SpotLight } from "three";
import { homeView, stationIndex } from "@/content/stations";
import { Ball } from "./Ball";
import { Bookshelf } from "./Bookshelf";
import { ContactShadows } from "./ContactShadows";
import { CameraRig } from "./CameraRig";
import { Lockers } from "./Lockers";
import { Personal } from "./Personal";
import { Props } from "./Props";
import { Room } from "./Room";
import { TrophyCabinet } from "./TrophyCabinet";
import { Tunnel } from "./Tunnel";
import { Whiteboard } from "./Whiteboard";

/** A spotlight aimed at a point in the room. */
function Spot({
  position,
  target,
  ...props
}: {
  position: [number, number, number];
  target: [number, number, number];
  intensity: number;
  angle: number;
  color: string;
  castShadow?: boolean;
}) {
  const ref = useRef<SpotLight>(null);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const light = ref.current;
    if (!light) return;
    light.target.position.set(...target);
    scene.add(light.target);
    return () => {
      scene.remove(light.target);
    };
  }, [scene, target]);
  return (
    <spotLight
      ref={ref}
      position={position}
      penumbra={0.85}
      decay={1.4}
      shadow-mapSize={[1024, 1024]}
      shadow-bias={-0.0003}
      {...props}
    />
  );
}

const LOCKER_TARGET: [number, number, number] = [0, 1.2, -4.6];
const CABINET_TARGET: [number, number, number] = [3.75, 1.2, -4.6];
const FLOOR_TARGET: [number, number, number] = [0, 0, 0.5];
const SHELF_TARGET: [number, number, number] = [-4.3, 1.2, -2.2];
const BOARD_TARGET: [number, number, number] = [4.35, 1.2, -1.3];

/**
 * Compiles every shader in the background (where the browser supports it)
 * before the first frame, so the page doesn't freeze while they build.
 */
function Warmup({ onReady }: { onReady: () => void }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    let alive = true;
    gl.compileAsync(scene, camera)
      .catch(() => undefined)
      .then(() => alive && onReady());
    return () => {
      alive = false;
    };
  }, [gl, scene, camera, onReady]);
  return null;
}

/**
 * Shadows are re-rendered only for a few seconds after the page changes (when
 * the shirt, trophies, notebook or board are moving), not every frame.
 */
function ShadowManager() {
  const pathname = usePath();
  // Frame time until which shadows keep refreshing; reset whenever the page changes.
  const until = useRef({ t: 0, path: "" });
  useFrame(({ gl }) => {
    const u = until.current;
    if (u.path !== pathname) {
      u.path = pathname;
      u.t = performance.now() + 3500;
    }
    gl.shadowMap.autoUpdate = false;
    if (performance.now() < u.t) gl.shadowMap.needsUpdate = true;
  });
  return null;
}

function Lights() {
  return (
    <>
      {/* Low, cool fill so corners fall off into shade; the spots do the work.
          (A strong even fill is what made the room look flat.) */}
      <ambientLight intensity={0.12} color="#c3ccec" />
      <hemisphereLight args={["#f1f2f6", "#161a28", 0.42]} />
      {/* main overhead light, the only one that casts shadows */}
      <Spot position={[0, 3.3, 1.2]} target={FLOOR_TARGET} angle={1.1} intensity={34} color="#fff7ee" castShadow />
      {/* warm pools on the lockers and the cabinet */}
      <Spot position={[0, 3.3, -1.2]} target={LOCKER_TARGET} angle={0.75} intensity={26} color="#ffe2b8" />
      <Spot position={[3.75, 3.3, -1.8]} target={CABINET_TARGET} angle={0.5} intensity={14} color="#ffd9a0" />
      {/* soft pools on the bookshelf and the tactics board, so they aren't left in the dark */}
      <Spot position={[-3.2, 3.3, -0.6]} target={SHELF_TARGET} angle={0.7} intensity={10} color="#ffe6c8" />
      <Spot position={[3.2, 3.3, 0.4]} target={BOARD_TARGET} angle={0.7} intensity={10} color="#fff7ee" />
      {/* cool fill along the side walls */}
    </>
  );
}

export default function Scene() {
  const router = useRouter();
  const pathname = usePath();
  const focused = stationIndex(pathname) >= 0;
  // Phones get fewer effects so they stay smooth.
  const [lite] = useState(() => window.matchMedia("(max-width: 767px)").matches);
  const [ready, setReady] = useState(false);
  const onReady = useCallback(() => {
    setReady(true);
    // Tell the page the room is up once its first frames have actually drawn.
    requestAnimationFrame(() => requestAnimationFrame(markRoomReady));
  }, []);
  useEffect(() => resetRoomReady, []);

  return (
    <>
    <Canvas
      // Hold rendering until shaders have compiled in the background.
      frameloop={ready ? "always" : "never"}
      shadows
      // Never render below 1.5x on desktop: dropping resolution is what made text
      // blurry. When frames drop, the heavy effects go first instead.
      dpr={lite ? [1, 1.5] : [1, 2]}
      // A near plane this tight was wasting depth precision and made layered
      // surfaces (wall washes, decals) flicker; nothing gets closer than ~0.4m.
      camera={{ position: homeView.position, fov: 45, near: 0.3, far: 40 }}
      gl={{ antialias: false, toneMapping: AgXToneMapping, toneMappingExposure: 1.4 }}
      // Clicking anything that isn't an object takes you back to the room.
      onPointerMissed={() => {
        if (focused) router.push("/");
      }}
    >
      <color attach="background" args={["#070b1a"]} />
      <fog attach="fog" args={["#070b1a", 20, 40]} />
            <Suspense fallback={null}>
        <Lights />
        <Room />
        <Lockers />
        <TrophyCabinet />
        <Bookshelf />
        <Whiteboard />
        <Tunnel />
        <Props />
        <Personal />
        <Warmup onReady={onReady} />
        <ShadowManager />
        <Ball />
        {/* soft grounding under everything that stands on the floor, baked once */}
        <ContactShadows width={9.8} depth={7} position={[0, 0.003, -1.5]} />
        {/* Soft reflections for the metal and gold, generated locally */}
        <Environment resolution={128} frames={1} environmentIntensity={0.45}>
          <Lightformer intensity={3} position={[0, 4, 0]} rotation-x={Math.PI / 2} scale={[8, 4, 1]} />
          <Lightformer intensity={2} position={[-5, 2, 2]} rotation-y={Math.PI / 2} scale={[4, 2, 1]} />
          <Lightformer intensity={2} position={[5, 2, 2]} rotation-y={-Math.PI / 2} scale={[4, 2, 1]} />
          <Lightformer intensity={2.5} color="#ffe6c4" position={[0, 2, 9]} scale={[10, 3, 1]} />
        </Environment>
      </Suspense>
      <CameraRig />
      <EffectComposer multisampling={0} enableNormalPass={false}>
        <Vignette offset={0.32} darkness={0.6} />
        <SMAA />
      </EffectComposer>
    </Canvas>
    </>
  );
}
