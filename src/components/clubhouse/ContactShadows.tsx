"use client";

import { useFrame } from "@react-three/fiber";
import { useEffect, useMemo, useRef } from "react";
import {
  Color,
  Mesh,
  MeshBasicMaterial,
  MeshDepthMaterial,
  OrthographicCamera,
  PlaneGeometry,
  ShaderMaterial,
  WebGLRenderTarget,
  type Object3D,
  type Scene,
  type WebGLRenderer,
} from "three";
import { HorizontalBlurShader, VerticalBlurShader } from "three-stdlib";

type Parts = {
  target: WebGLRenderTarget;
  scratch: WebGLRenderTarget;
  camera: OrthographicCamera;
  depthMaterial: MeshDepthMaterial;
  h: ShaderMaterial;
  v: ShaderMaterial;
  blurPlane: Mesh;
  rw: number;
  rh: number;
};

/** Renders the depth of everything just above the floor, then blurs it. */
function bake(
  gl: WebGLRenderer,
  scene: Scene,
  parts: Parts,
  self: Object3D,
  position: [number, number, number],
  far: number,
  blur: number,
) {
  const { target, scratch, camera, depthMaterial, h, v, blurPlane, rw, rh } = parts;
  camera.position.set(position[0], position[1], position[2]);
  camera.updateMatrixWorld();

  const hidden: Object3D[] = [];
  const hide = (o: Object3D, skip: boolean) => {
    const out = skip || !!o.userData.noContactShadow;
    const m = (o as Mesh).material as { transparent?: boolean } | { transparent?: boolean }[] | undefined;
    const seeThrough = Array.isArray(m) ? m.some((x) => x.transparent) : !!m?.transparent;
    if (o.visible && (out || seeThrough || o === self)) {
      o.visible = false;
      hidden.push(o);
    }
    for (const c of o.children) hide(c, out);
  };
  hide(scene, false);

  const background = scene.background;
  scene.background = null;
  scene.overrideMaterial = depthMaterial;
  gl.setRenderTarget(target);
  gl.clear();
  gl.render(scene, camera);
  scene.overrideMaterial = null;
  scene.background = background;
  for (const o of hidden) o.visible = true;

  // three blur passes, wide to fine: a soft ~40cm falloff without banding
  blurPlane.position.set(position[0], position[1] + far / 2, position[2]);
  blurPlane.updateMatrixWorld();
  const pass = (amount: number) => {
    blurPlane.material = h;
    h.uniforms.tDiffuse.value = target.texture;
    h.uniforms.h.value = amount / rw;
    gl.setRenderTarget(scratch);
    gl.render(blurPlane, camera);
    blurPlane.material = v;
    v.uniforms.tDiffuse.value = scratch.texture;
    v.uniforms.v.value = amount / rh;
    gl.setRenderTarget(target);
    gl.render(blurPlane, camera);
  };
  pass(blur * 2);
  pass(blur);
  pass(blur * 0.5);
  gl.setRenderTarget(null);
}

/**
 * Soft shadows where things meet the floor (under lockers, legs, the bench),
 * rendered ONCE when the room loads and then left alone, so they cost nothing
 * per frame. Based on drei's ContactShadows, with two differences:
 * - see-through things (glows, glass, decals) don't cast, since they would
 *   leave solid dark squares;
 * - anything marked `userData.noContactShadow` (the kickable ball, which moves)
 *   is skipped, along with everything inside it.
 */
export function ContactShadows({
  width,
  depth,
  position,
  far = 1.0,
  opacity = 0.85,
  blur = 3.2,
  texelsPerMetre = 64,
  color = "#04071a",
}: {
  width: number;
  depth: number;
  position: [number, number, number];
  far?: number;
  opacity?: number;
  blur?: number;
  texelsPerMetre?: number;
  color?: string;
}) {
  const shown = useRef<Mesh>(null);
  const baked = useRef(0);

  const parts = useMemo(() => {
    const rw = Math.min(2048, Math.round(width * texelsPerMetre));
    const rh = Math.min(2048, Math.round(depth * texelsPerMetre));
    const target = new WebGLRenderTarget(rw, rh);
    const scratch = new WebGLRenderTarget(rw, rh);
    target.texture.generateMipmaps = scratch.texture.generateMipmaps = false;
    // looks straight up from just under the floor
    const camera = new OrthographicCamera(-width / 2, width / 2, depth / 2, -depth / 2, 0, far);
    camera.rotation.x = Math.PI / 2;
    const depthMaterial = new MeshDepthMaterial();
    depthMaterial.depthTest = depthMaterial.depthWrite = false;
    depthMaterial.onBeforeCompile = (shader) => {
      shader.uniforms.ucolor = { value: new Color(color) };
      shader.fragmentShader = shader.fragmentShader
        .replace("void main() {", "uniform vec3 ucolor;\nvoid main() {")
        // darker the closer a surface is to the floor
        .replace("vec4( vec3( 1.0 - fragCoordZ ), opacity );", "vec4( ucolor * fragCoordZ * 2.0, ( 1.0 - fragCoordZ ) * 1.0 );");
    };
    const h = new ShaderMaterial(HorizontalBlurShader);
    const v = new ShaderMaterial(VerticalBlurShader);
    h.depthTest = v.depthTest = false;
    const blurGeometry = new PlaneGeometry(width, depth).rotateX(Math.PI / 2);
    const blurPlane = new Mesh(blurGeometry);
    const material = new MeshBasicMaterial({ map: target.texture, transparent: true, opacity, depthWrite: false });
    return { target, scratch, camera, depthMaterial, h, v, blurPlane, blurGeometry, material, rw, rh };
  }, [width, depth, far, opacity, texelsPerMetre, color]);

  useEffect(
    () => () => {
      parts.target.dispose();
      parts.scratch.dispose();
      parts.depthMaterial.dispose();
      parts.h.dispose();
      parts.v.dispose();
      parts.blurGeometry.dispose();
      parts.material.dispose();
    },
    [parts],
  );

  useFrame(({ gl, scene }) => {
    // Bake on the second frame, once every object has its world position.
    if (baked.current++ !== 1 || !shown.current) return;
    bake(gl, scene, parts, shown.current, position, far, blur);
  });

  return (
    <mesh
      ref={shown}
      position={position}
      rotation-x={-Math.PI / 2}
      scale={[1, -1, 1]}
      material={parts.material}
      raycast={() => null}
      renderOrder={1}
    >
      <planeGeometry args={[width, depth]} />
    </mesh>
  );
}
