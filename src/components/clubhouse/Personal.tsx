"use client";

import { Color, MeshBasicMaterial } from "three";
import { useCanvasTexture } from "./helpers";
import { ROOM } from "./Room";
import { crispMaps, preloadModel, useModel } from "./useModel";
import { Optional } from "./Optional";

/**
 * Things in the room that are specifically mine: my laptop on the bench.
 */

function drawCode(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#0d1326";
  ctx.fillRect(0, 0, w, h);
  ctx.fillStyle = "#18203a";
  ctx.fillRect(0, 0, w, 34);
  ctx.fillStyle = "rgba(245,247,251,0.7)";
  ctx.font = "500 18px Menlo, monospace";
  ctx.textBaseline = "middle";
  ctx.fillText("tabet / model.py", 20, 18);
  // Real code from the TaBet repo (soccer (premier league)/tabet/model.py).
  const lines: [string, string][] = [
    ["#7fb2ff", "def dc_correct(m, lh, la, rho):"],
    ["#9aa6c8", '    """Dixon-Coles low-score factors,'],
    ["#9aa6c8", '    floored at 0, then renormalise."""'],
    ["#f5f7fb", "    m[0, 0] *= max(1 - lh * la * rho, 0.0)"],
    ["#f5f7fb", "    m[0, 1] *= max(1 + lh * rho, 0.0)"],
    ["#f5f7fb", "    m[1, 0] *= max(1 + la * rho, 0.0)"],
    ["#f5f7fb", "    m[1, 1] *= max(1 - rho, 0.0)"],
    ["#c9a55a", "    return m / m.sum()"],
    ["#9aa6c8", ""],
    ["#9aa6c8", "# 247 tests passed"],
  ];
  ctx.font = "500 20px Menlo, monospace";
  lines.forEach(([color, line], i) => {
    ctx.fillStyle = "rgba(245,247,251,0.25)";
    ctx.fillText(String(i + 1).padStart(2, " "), 16, 62 + i * 30);
    ctx.fillStyle = color;
    ctx.fillText(line, 56, 62 + i * 30);
  });
}

/** My laptop, open on the bench in front of my locker. */
function Laptop({ position }: { position: [number, number, number] }) {
  return (
    <group position={position} rotation-y={0.25}>
      <Optional>
        <LaptopModel />
      </Optional>
    </group>
  );
}

/** The laptop, modelled in Blender, with TaBet's code painted on its screen. */
function LaptopModel() {
  const screen = useCanvasTexture(640, 400, drawCode);
  const object = useModel("laptop.glb", (mesh, mat) => {
    // the trackpad, its gap and the speaker grilles lie flush on the deck;
    // lift them in depth so they don't flicker through it
    const lift = { Trackpad: 2, TrackpadGap: 1, Speakers: 1 }[mesh.name];
    if (lift) {
      mat.polygonOffset = true;
      mat.polygonOffsetFactor = -lift;
      mat.polygonOffsetUnits = -2 * lift;
      return mat;
    }
    if (mesh.name !== "Screen") return;
    const tex = screen.clone();
    tex.flipY = false; // glTF UVs
    tex.needsUpdate = true;
    // the screen lies flush in the lid; lift it in depth so it never loses to
    // the lid behind it, whatever order the two are drawn in
    const screenMat = new MeshBasicMaterial({ map: tex, color: new Color(0.95, 0.95, 0.95), toneMapped: false });
    screenMat.polygonOffset = true;
    screenMat.polygonOffsetFactor = -1;
    screenMat.polygonOffsetUnits = -2;
    return crispMaps(screenMat);
  }, { merge: true });
  return <primitive object={object} />;
}
preloadModel("laptop.glb");


export function Personal() {
  return (
    <>
      {/* on the bench, in front of locker 19 */}
      <Laptop position={[-0.22, 0.525, ROOM.BACK + 0.92]} />
    </>
  );
}

