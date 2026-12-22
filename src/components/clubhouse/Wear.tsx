"use client";

import { CanvasTexture, SRGBColorSpace } from "three";
import { ROOM } from "./Room";

/**
 * The room in use rather than fresh from the showroom: soft contact shadows
 * that settle the furniture and the loose kit onto the floor (the polished
 * floor's reflection washes out the baked ones). The floor itself stays
 * pristine; the wear is on the kit (muddy boots).
 */

let blob: CanvasTexture | null = null;
/** A soft-edged dark rectangle: darkest in the middle, feathered to nothing. */
function getBlob() {
  if (!blob) {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d")!;
    // only the blurred shadow of a rectangle drawn far off-canvas lands here
    ctx.shadowColor = "rgba(0,0,0,1)";
    ctx.shadowBlur = 46;
    ctx.shadowOffsetX = 1000;
    ctx.fillStyle = "#000";
    ctx.fillRect(56 - 1000, 56, 144, 144);
    blob = new CanvasTexture(c);
    blob.colorSpace = SRGBColorSpace;
  }
  return blob;
}

/** A contact shadow on the floor: centre, footprint (w x d, metres), turn and strength. */
function Contact({ x, z, w, d, ry = 0, opacity = 0.4 }: { x: number; z: number; w: number; d: number; ry?: number; opacity?: number }) {
  return (
    <mesh position={[x, 0.006, z]} rotation={[-Math.PI / 2, 0, ry]} renderOrder={1}>
      {/* the texture's rectangle fills the middle 56% of it, so pad the plane to match */}
      <planeGeometry args={[w / 0.56, d / 0.56]} />
      <meshBasicMaterial map={getBlob()} transparent opacity={opacity} depthWrite={false} polygonOffset polygonOffsetFactor={-3} />
    </mesh>
  );
}

export function Wear() {
  const lockersZ = ROOM.BACK + 0.25 + 0.06;
  return (
    <>
      {/* the locker run and the bench in front of it */}
      <Contact x={0} z={lockersZ + 0.05} w={4.8} d={0.6} opacity={0.35} />
      <Contact x={0} z={lockersZ + 0.55} w={4.75} d={0.5} opacity={0.3} />
      {/* trophy cabinet */}
      <Contact x={3.75} z={lockersZ} w={1.55} d={0.55} opacity={0.42} />
      {/* boot-room wall */}
      <Contact x={-4.3} z={-2.2} w={1.85} d={0.48} ry={Math.PI / 2 - 0.25} opacity={0.42} />
      {/* tactics board's castors */}
      <Contact x={4.35} z={-1.3} w={1.9} d={0.55} ry={-(Math.PI / 2 - 0.25)} opacity={0.22} />
      {/* the kit bag by the bench */}
      <Contact x={2.2} z={lockersZ + 1.17} w={0.6} d={0.3} ry={-0.42} opacity={0.55} />
    </>
  );
}
