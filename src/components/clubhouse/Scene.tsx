"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Bloom, EffectComposer, Noise, Vignette } from "@react-three/postprocessing";
import { Suspense } from "react";
import { homeView } from "@/content/stations";
import { Ball } from "./Ball";
import { Bookshelf } from "./Bookshelf";
import { CameraRig } from "./CameraRig";
import { Lockers } from "./Lockers";
import { Room } from "./Room";
import { TrophyCabinet } from "./TrophyCabinet";
import { Tunnel } from "./Tunnel";
import { Whiteboard } from "./Whiteboard";

function Lights() {
  return (
    <>
      <ambientLight intensity={0.35} color="#9fb0ff" />
      <hemisphereLight args={["#ffe6c0", "#0b0f1a", 0.45]} />
      <spotLight
        position={[0, 3.7, 1]}
        angle={1.05}
        penumbra={0.8}
        intensity={45}
        decay={1.6}
        color="#ffe2b0"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
      />
      <pointLight position={[-3, 3.4, -3]} intensity={6} decay={1.6} color="#ffd9a8" />
      <pointLight position={[3, 3.4, -3]} intensity={6} decay={1.6} color="#ffd9a8" />
      <pointLight position={[0, 3.4, 3.5]} intensity={5} decay={1.6} color="#c9d6ff" />
    </>
  );
}

export default function Scene() {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: homeView.position, fov: 50, near: 0.05, far: 60 }}
      gl={{ antialias: true }}
    >
      <color attach="background" args={["#05070c"]} />
      <fog attach="fog" args={["#05070c", 18, 34]} />
      <Suspense fallback={null}>
        <Lights />
        <Room />
        <Lockers />
        <TrophyCabinet />
        <Bookshelf />
        <Whiteboard />
        <Tunnel />
        <Ball />
        {/* Soft studio reflections for the metal and gold, generated locally */}
        <Environment resolution={256} environmentIntensity={0.5}>
          <Lightformer intensity={3} position={[0, 4, 0]} rotation-x={Math.PI / 2} scale={[8, 1, 1]} />
          <Lightformer intensity={2} position={[-5, 2, 2]} rotation-y={Math.PI / 2} scale={[4, 2, 1]} />
          <Lightformer intensity={2} position={[5, 2, 2]} rotation-y={-Math.PI / 2} scale={[4, 2, 1]} />
          <Lightformer intensity={1.5} color="#ff4a1c" position={[0, 1, 6]} scale={[6, 1, 1]} />
          <Lightformer intensity={2.5} position={[0, 2, 9]} scale={[10, 3, 1]} />
        </Environment>
      </Suspense>
      <CameraRig />
      <EffectComposer>
        <Bloom mipmapBlur luminanceThreshold={1} intensity={0.9} radius={0.7} />
        <Vignette offset={0.3} darkness={0.75} />
        <Noise opacity={0.035} />
      </EffectComposer>
    </Canvas>
  );
}
