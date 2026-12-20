"use client";

import { Environment, Lightformer } from "@react-three/drei";
import { Canvas } from "@react-three/fiber";
import { Bloom, EffectComposer, Vignette } from "@react-three/postprocessing";
import { Suspense } from "react";
import { homeView } from "@/content/stations";
import { Ball } from "./Ball";
import { Bookshelf } from "./Bookshelf";
import { CameraRig } from "./CameraRig";
import { Lockers } from "./Lockers";
import { Props } from "./Props";
import { Room } from "./Room";
import { TrophyCabinet } from "./TrophyCabinet";
import { Tunnel } from "./Tunnel";
import { Whiteboard } from "./Whiteboard";

function Lights() {
  return (
    <>
      <ambientLight intensity={0.32} color="#b9c6ff" />
      <hemisphereLight args={["#eef3ff", "#1a2033", 0.45]} />
      <spotLight
        position={[0, 3.5, 0.5]}
        angle={1.15}
        penumbra={0.9}
        intensity={38}
        decay={1.5}
        color="#f4f7ff"
        castShadow
        shadow-mapSize={[2048, 2048]}
        shadow-bias={-0.0004}
      />
      {[-3.6, 0, 3.6].map((x) => (
        <pointLight key={x} position={[x, 3.4, -3]} intensity={5} decay={1.6} color="#f2f5ff" />
      ))}
      {[-3.6, 3.6].map((x) => (
        <pointLight key={`f${x}`} position={[x, 3.4, 1]} intensity={4} decay={1.6} color="#f2f5ff" />
      ))}
    </>
  );
}

export default function Scene() {
  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ position: homeView.position, fov: 45, near: 0.05, far: 80 }}
      gl={{ antialias: true }}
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
        <Ball />
        {/* Soft reflections for the metal and gold, generated locally */}
        <Environment resolution={256} environmentIntensity={0.55}>
          <Lightformer intensity={3} position={[0, 4, 0]} rotation-x={Math.PI / 2} scale={[8, 4, 1]} />
          <Lightformer intensity={2} position={[-5, 2, 2]} rotation-y={Math.PI / 2} scale={[4, 2, 1]} />
          <Lightformer intensity={2} position={[5, 2, 2]} rotation-y={-Math.PI / 2} scale={[4, 2, 1]} />
          <Lightformer intensity={2.5} position={[0, 2, 9]} scale={[10, 3, 1]} />
        </Environment>
      </Suspense>
      <CameraRig />
      <EffectComposer>
        <Bloom mipmapBlur luminanceThreshold={1} intensity={0.6} radius={0.6} />
        <Vignette offset={0.35} darkness={0.55} />
      </EffectComposer>
    </Canvas>
  );
}
