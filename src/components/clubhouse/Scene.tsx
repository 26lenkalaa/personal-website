"use client";

import { usePath } from "@/lib/usePath";
import { Environment, Lightformer, PerformanceMonitor, SoftShadows } from "@react-three/drei";
import { Canvas, useThree } from "@react-three/fiber";
import { Bloom, EffectComposer, N8AO, SMAA, Vignette } from "@react-three/postprocessing";
import { useRouter } from "next/navigation";
import { Suspense, useEffect, useRef, useState } from "react";
import { AgXToneMapping, type SpotLight } from "three";
import { homeView, stationIndex } from "@/content/stations";
import { Ball } from "./Ball";
import { HoverGlow } from "./Hotspot";
import { Bookshelf } from "./Bookshelf";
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
      shadow-mapSize={[2048, 2048]}
      shadow-bias={-0.0003}
      {...props}
    />
  );
}

const LOCKER_TARGET: [number, number, number] = [0, 1.2, -4.6];
const CABINET_TARGET: [number, number, number] = [3.7, 1.2, -4.6];
const FLOOR_TARGET: [number, number, number] = [0, 0, 0.5];

function Lights() {
  return (
    <>
      <ambientLight intensity={0.27} color="#9fb3ff" />
      <hemisphereLight args={["#e8eeff", "#141a2c", 0.35]} />
      {/* main overhead light, the only one that casts shadows */}
      <Spot position={[0, 3.5, 2]} target={FLOOR_TARGET} angle={1.1} intensity={26} color="#f4f6ff" castShadow />
      {/* warm pools on the lockers and the cabinet */}
      <Spot position={[0, 3.5, -1.2]} target={LOCKER_TARGET} angle={0.75} intensity={18} color="#ffe2b8" />
      <Spot position={[3.7, 3.5, -1.8]} target={CABINET_TARGET} angle={0.5} intensity={11} color="#ffd9a0" />
      {/* cool fill along the side walls */}
      <pointLight position={[-4.5, 3.2, -1.5]} intensity={4} decay={1.6} color="#c9d8ff" />
      <pointLight position={[4.5, 3.2, -1.5]} intensity={4} decay={1.6} color="#c9d8ff" />
      <pointLight position={[0, 3.2, 4]} intensity={3} decay={1.6} color="#dfe6ff" />
    </>
  );
}

export default function Scene() {
  const router = useRouter();
  const pathname = usePath();
  const focused = stationIndex(pathname) >= 0;
  // Phones get fewer effects so they stay smooth.
  const [lite] = useState(() => window.matchMedia("(max-width: 767px)").matches);
  // If frames start dropping (slow laptop, busy phone), step quality down.
  const [degraded, setDegraded] = useState(false);
  const light = lite || degraded;

  return (
    <Canvas
      shadows
      // Never render below 1.5x on desktop: dropping resolution is what made text
      // blurry. When frames drop, the heavy effects go first instead.
      dpr={lite ? [1, 1.5] : degraded ? [1.5, 1.5] : [1, 2]}
      camera={{ position: homeView.position, fov: 45, near: 0.05, far: 80 }}
      gl={{ antialias: false, toneMapping: AgXToneMapping, toneMappingExposure: 1.6 }}
      // Clicking anything that isn't an object takes you back to the room.
      onPointerMissed={() => {
        if (focused) router.push("/");
      }}
    >
      <color attach="background" args={["#070b1a"]} />
      <fog attach="fog" args={["#070b1a", 20, 40]} />
      <PerformanceMonitor onDecline={() => setDegraded(true)} flipflops={2} />
      <SoftShadows size={22} samples={light ? 6 : 12} focus={0.5} />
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
        <HoverGlow />
        <Ball />
        {/* Soft reflections for the metal and gold, generated locally */}
        <Environment resolution={256} environmentIntensity={0.4}>
          <Lightformer intensity={3} position={[0, 4, 0]} rotation-x={Math.PI / 2} scale={[8, 4, 1]} />
          <Lightformer intensity={2} position={[-5, 2, 2]} rotation-y={Math.PI / 2} scale={[4, 2, 1]} />
          <Lightformer intensity={2} position={[5, 2, 2]} rotation-y={-Math.PI / 2} scale={[4, 2, 1]} />
          <Lightformer intensity={2.5} color="#ffe6c4" position={[0, 2, 9]} scale={[10, 3, 1]} />
        </Environment>
      </Suspense>
      <CameraRig />
      <EffectComposer multisampling={0} enableNormalPass={false}>
        {light ? <></> : <N8AO aoRadius={0.8} intensity={2.2} distanceFalloff={0.6} quality="medium" />}
        <Bloom mipmapBlur luminanceThreshold={1.1} intensity={0.28} radius={0.5} />
        <Vignette offset={0.32} darkness={0.6} />
        <SMAA />
      </EffectComposer>
    </Canvas>
  );
}
