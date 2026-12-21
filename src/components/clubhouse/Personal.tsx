"use client";

import { Color, MeshBasicMaterial, MeshPhysicalMaterial, type Texture } from "three";
import { C, display, text, useCanvasTexture } from "./helpers";
import { Hotspot } from "./Hotspot";
import { ROOM } from "./Room";
import { CABINET_X } from "./TrophyCabinet";
import { crispMaps, preloadModel, useModel } from "./useModel";
import { Optional } from "./Optional";

/**
 * Things in the room that are specifically mine: a TV with a TaBet forecast, my laptop on the bench, and a flask from the lab.
 */

const TV_H = 0.58;

function drawForecast(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#0a1230";
  ctx.fillRect(0, 0, w, h);
  // top bar
  ctx.fillStyle = "#132257";
  ctx.fillRect(0, 0, w, 70);
  ctx.fillStyle = C.lily;
  ctx.font = display(38);
  ctx.textBaseline = "middle";
  ctx.fillText("TaBet", 30, 36);
  ctx.font = text(22, 500);
  ctx.fillStyle = "rgba(245,247,251,0.6)";
  ctx.fillText("Premier League forecasts", 150, 37);
  // Marked as an example: these aren't a real TaBet forecast.
  ctx.textAlign = "right";
  ctx.font = text(20, 700);
  ctx.fillStyle = "rgba(245,247,251,0.75)";
  ctx.fillText("EXAMPLE", w - 30, 37);

  // fixture
  ctx.textAlign = "center";
  ctx.font = display(56);
  ctx.fillStyle = C.lily;
  ctx.fillText("TOTTENHAM", w * 0.27, 140);
  ctx.fillText("ARSENAL", w * 0.73, 140);
  ctx.font = text(26, 500);
  ctx.fillStyle = "rgba(245,247,251,0.55)";
  ctx.fillText("vs", w / 2, 140);

  // win / draw / loss bar
  const probs = [0.43, 0.26, 0.31];
  const colors = [C.lily, "#5b6b9c", "#7fb2ff"];
  const labels = ["Spurs", "Draw", "Arsenal"];
  let x = 40;
  const barW = w - 80;
  probs.forEach((p, i) => {
    ctx.fillStyle = colors[i];
    ctx.fillRect(x, 190, barW * p - 4, 44);
    ctx.fillStyle = i === 0 ? "#0a1230" : C.lily;
    ctx.font = text(24, 700);
    ctx.fillText(`${labels[i]} ${Math.round(p * 100)}%`, x + (barW * p) / 2, 213);
    x += barW * p;
  });

  // The real headline result, from the TaBet README.
  ctx.fillStyle = "rgba(245,247,251,0.12)";
  ctx.fillRect(40, 268, w - 80, 2);
  ctx.textAlign = "left";
  ctx.fillStyle = "rgba(245,247,251,0.6)";
  ctx.font = text(22, 500);
  ctx.fillText("Backtest vs Pinnacle closing odds · 760 matches, 2024-26", 40, 305);
  ctx.fillStyle = C.lily;
  ctx.font = display(46);
  ctx.fillText("0.008 behind", 40, 365);
  ctx.fillStyle = "rgba(245,247,251,0.6)";
  ctx.font = text(22, 500);
  ctx.fillText("in log loss (lower is better)", 40, 410);
  ctx.textAlign = "right";
  ctx.fillStyle = "#7fb2ff";
  ctx.font = text(24, 700);
  ctx.fillText("Half the gap of", w - 40, 352);
  ctx.fillText("a results-only model", w - 40, 384);
}

function TVModel({ tex }: { tex: Texture }) {
  const object = useModel("tv.glb", (mesh) => {
    if (mesh.name !== "Screen") return;
    const screen = tex.clone();
    screen.flipY = false; // glTF UVs
    screen.needsUpdate = true;
    return crispMaps(new MeshBasicMaterial({ map: screen, color: new Color(0.95, 0.95, 0.95), toneMapped: false }));
  }, { merge: true });
  // the Hotspot sits 6 cm off the wall; the model's mount reaches 8.6 cm back
  return <primitive object={object} position-z={0.026} />;
}
preloadModel("tv.glb");

/** A wall TV above the trophy cabinet: an example TaBet forecast and the real backtest result. Drawn once: redrawing it every second caused a visible hitch. */
function TV() {
  // drawn at the sharp scale (2048 px wide on desktop, less on phones) so the small print reads
  const tex = useCanvasTexture(1024, 460, (ctx, w, h) => drawForecast(ctx, w, h));
  return (
    <Hotspot
      href="/projects/tabet"
      label="TaBet forecasts"
      // High enough that the PROJECTS sign in front of it no longer covers its bottom line.
      position={[CABINET_X, 2.88, ROOM.BACK + 0.06]}
      labelPosition={[0, TV_H / 2 + 0.2, 0.2]}
    >
      {/* the TV itself is modelled in Blender; the forecast is painted on its screen */}
      <Optional>
        <TVModel tex={tex} />
      </Optional>
    </Hotspot>
  );
}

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

/** An Erlenmeyer flask, a souvenir from the lab, modelled in Blender. */
function Flask({ position }: { position: [number, number, number] }) {
  return (
    <group position={position}>
      <Optional>
        <FlaskModel />
      </Optional>
    </group>
  );
}

function FlaskModel() {
  const object = useModel("flask.glb", (mesh, mat) => {
    if (mesh.name !== "Flask") return;
    // simple see-through glass: real refraction (transmission) costs an extra render pass
    mesh.castShadow = false;
    return new MeshPhysicalMaterial({ color: mat.color, transparent: true, opacity: 0.25, roughness: 0.05, ior: 1.47, depthWrite: false });
  });
  return <primitive object={object} />;
}
preloadModel("flask.glb");

export function Personal() {
  return (
    <>
      <TV />
      {/* on the bench, in front of locker 19 */}
      <Laptop position={[-0.22, 0.525, ROOM.BACK + 0.92]} />
    </>
  );
}

export { Flask };
