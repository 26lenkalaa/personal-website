"use client";

import { createPortal, useThree } from "@react-three/fiber";
import { type ReactNode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { type CubeCamera, HalfFloatType, Scene, WebGLCubeRenderTarget } from "three";

/**
 * The room's reflections for metal and gold: its children (Lightformers) are
 * drawn once into a small cube map that becomes the scene's environment.
 *
 * This is what drei's <Environment> does when given children (its "portal"
 * mode, one frame), minus its imports: drei's version also brings in the
 * loaders for environment files (HDR, EXR and gain-map JPEGs, about 60-90 KB
 * of code) that this room never uses, and they sat in the 3D code that every
 * visitor downloads and parses.
 */
export function RoomEnvironment({ children, resolution = 128, intensity = 1 }: { children: ReactNode; resolution?: number; intensity?: number }) {
  // (read in the effect: the renderer and scene are three.js objects to change, not React state)
  const get = useThree((s) => s.get);
  const camera = useRef<CubeCamera>(null);
  const [virtual] = useState(() => new Scene());
  const target = useMemo(() => {
    const t = new WebGLCubeRenderTarget(resolution);
    t.texture.type = HalfFloatType;
    return t;
  }, [resolution]);
  useEffect(() => () => target.dispose(), [target]);

  // (a layout effect: the children have mounted into the virtual scene by now)
  useLayoutEffect(() => {
    const { gl, scene } = get();
    const autoClear = gl.autoClear;
    gl.autoClear = true;
    camera.current?.update(gl, virtual);
    gl.autoClear = autoClear;
    const before = { environment: scene.environment, intensity: scene.environmentIntensity };
    scene.environment = target.texture;
    scene.environmentIntensity = intensity;
    return () => {
      scene.environment = before.environment;
      scene.environmentIntensity = before.intensity;
    };
  }, [children, get, virtual, target, intensity]);

  return createPortal(
    <>
      {children}
      <cubeCamera ref={camera} args={[0.1, 1000, target]} />
    </>,
    virtual,
  );
}
