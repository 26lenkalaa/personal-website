"use client";

import { useMemo } from "react";
import { MeshStandardMaterial, type Object3D, type Mesh } from "three";
import { drawCrestBadge } from "@/lib/crest";
import { C, useCanvasTexture } from "./helpers";
import { surfaceMaterial, useSurface } from "./surfaces";
import { crispOnCompile, preloadModel, useModel } from "./useModel";
import { Optional } from "./Optional";

// The team-talk table in the middle of the room, like the low oak table in the
// foreground of an EA FC dressing room: light oak, the club crest inlaid in
// the top, and what's left on it after a team talk (a tactics clipboard, a
// folded bib, two bottles). Modelled in Blender:
// blender/agent-furniture/table/table.py -> team-table.glb.
//
// It's scenery only: nothing on it catches the pointer, so clicks pass
// straight through to the objects behind it.

// Light oak, paler and warmer than the lockers' darker oak, like the reference's table.
const LIGHT_OAK = "#c9a47a";
const noRaycast = () => null;

const cormorant = () => getComputedStyle(document.documentElement).getPropertyValue("--font-cormorant").trim() || "serif";

/** The crest's inlay: a navy lacquer roundel ringed in brass, with the club badge in it. */
function drawInlay(ctx: CanvasRenderingContext2D, w: number) {
  const c = w / 2;
  const brass = (r0: number, r1: number) => {
    const g = ctx.createLinearGradient(0, c - r1, 0, c + r1);
    g.addColorStop(0, "#f1d998");
    g.addColorStop(0.5, "#c9a55a");
    g.addColorStop(1, "#9c7a3a");
    ctx.beginPath();
    ctx.arc(c, c, r1, 0, Math.PI * 2);
    ctx.arc(c, c, r0, 0, Math.PI * 2, true);
    ctx.fillStyle = g;
    ctx.fill();
  };
  // the roundel, a touch lighter at the top like lacquer catching the ceiling
  const field = ctx.createLinearGradient(0, c - 470, 0, c + 470);
  field.addColorStop(0, "#1c2c68");
  field.addColorStop(1, C.navyDeep);
  ctx.beginPath();
  ctx.arc(c, c, 470, 0, Math.PI * 2);
  ctx.fillStyle = field;
  ctx.fill();
  // brass rings: a heavy outer band and a fine inner line, both thick enough to hold from across the room
  brass(472, 506);
  brass(418, 432);
  // a star either side, where a name would run round a ring
  ctx.fillStyle = "#d4b066";
  for (const sx of [-1, 1]) {
    ctx.save();
    ctx.translate(c + sx * 445, c);
    ctx.beginPath();
    for (let k = 0; k < 10; k++) {
      const r = k % 2 ? 7 : 17;
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // the club badge, gold-edged, standing in the middle
  drawCrestBadge(ctx, c, c + 8, 600, { font: cormorant() });
}

/** The clipboard's sheet: a printed half-pitch with the starting shape and two runs in gold. Bold lines only, no small print. */
function drawSheet(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = "#f6f4ee";
  ctx.fillRect(0, 0, w, h);
  // a navy header band, as on a club's team sheet
  ctx.fillStyle = C.navy;
  ctx.fillRect(0, 0, w, 88);
  ctx.fillStyle = "#c9a55a";
  ctx.fillRect(0, 88, w, 8);
  // the pitch: a half, printed in pale navy
  const x0 = 44, y0 = 140, pw = w - 88, ph = h - 190;
  ctx.strokeStyle = "rgba(19,34,87,0.55)";
  ctx.lineWidth = 6;
  ctx.strokeRect(x0, y0, pw, ph);
  ctx.beginPath();
  ctx.arc(x0 + pw / 2, y0, 82, 0, Math.PI);
  ctx.stroke();
  ctx.strokeRect(x0 + pw * 0.2, y0 + ph - 150, pw * 0.6, 150);
  ctx.strokeRect(x0 + pw * 0.36, y0 + ph - 56, pw * 0.28, 56);
  // the shape: navy discs for the players
  const players: [number, number][] = [
    [0.5, 0.93], [0.15, 0.72], [0.38, 0.76], [0.62, 0.76], [0.85, 0.72],
    [0.3, 0.52], [0.5, 0.58], [0.7, 0.52], [0.2, 0.25], [0.5, 0.18], [0.8, 0.25],
  ];
  ctx.fillStyle = C.navy;
  for (const [px, py] of players) {
    ctx.beginPath();
    ctx.arc(x0 + px * pw, y0 + py * ph, 17, 0, Math.PI * 2);
    ctx.fill();
  }
  // two runs drawn in gold marker, with arrowheads
  ctx.strokeStyle = "#b8923f";
  ctx.fillStyle = "#b8923f";
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  const run = (a: [number, number], ctrl: [number, number], b: [number, number]) => {
    const P = (p: [number, number]): [number, number] => [x0 + p[0] * pw, y0 + p[1] * ph];
    const [ax, ay] = P(a), [cx, cy] = P(ctrl), [bx, by] = P(b);
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.quadraticCurveTo(cx, cy, bx, by);
    ctx.stroke();
    const ang = Math.atan2(by - cy, bx - cx);
    ctx.beginPath();
    ctx.moveTo(bx + Math.cos(ang) * 22, by + Math.sin(ang) * 22);
    ctx.lineTo(bx + Math.cos(ang + 2.4) * 22, by + Math.sin(ang + 2.4) * 22);
    ctx.lineTo(bx + Math.cos(ang - 2.4) * 22, by + Math.sin(ang - 2.4) * 22);
    ctx.closePath();
    ctx.fill();
  };
  run([0.7, 0.47], [0.95, 0.35], [0.88, 0.1]);
  run([0.3, 0.47], [0.38, 0.3], [0.42, 0.12]);
}

function TableModel() {
  const oak = useSurface("oak", [1, 1], 0.6);
  // drawn at 1024 nominal (2048 on desktop), so the crest's lines stay crisp at an angle
  const inlay = useCanvasTexture(1024, 1024, (ctx, w) => drawInlay(ctx, w));
  const sheet = useCanvasTexture(512, 692, drawSheet);
  const object = useModel("team-table.glb", (mesh, mat) => {
    mesh.raycast = noRaycast;
    mesh.receiveShadow = true;
    if (mat.name === "Oak") return surfaceMaterial(oak, { color: LIGHT_OAK, roughness: 0.42, varnish: 0.35 });
    if (mat.name === "Inlay" || mat.name === "Paper") {
      mesh.castShadow = false;
      // glTF UVs: unflipped, the canvas's top edge lands on the quad's far
      // side, so the crest and the sheet stand upright to the room.
      const tex = mat.name === "Inlay" ? inlay : sheet;
      tex.flipY = false;
      tex.needsUpdate = true;
      const out = new MeshStandardMaterial({
        name: mat.name,
        map: tex,
        transparent: mat.name === "Inlay",
        roughness: mat.name === "Inlay" ? 0.38 : 0.85,
        metalness: mat.name === "Inlay" ? 0.2 : 0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      out.onBeforeCompile = crispOnCompile;
      return out;
    }
  });
  return <primitive object={object} />;
}
preloadModel("team-table.glb");

/** Two of the squad's bottles (the same model as at each place on the bench), left on the table. */
function Bottles() {
  const clutter = useModel("clutter.glb", (mesh) => {
    mesh.raycast = noRaycast;
  });
  const bottles = useMemo(() => {
    const src = clutter.getObjectByName("Bottle")!;
    const place: [[number, number, number], number][] = [
      [[0.73, 0.45, -0.25], 0.6],
      [[-0.71, 0.45, -0.24], 2.3],
    ];
    return place.map(([p, ry], i) => {
      const o: Object3D = src.clone();
      o.position.set(...p);
      o.rotation.set(0, ry, 0);
      o.name = `TableBottle-${i}`;
      o.traverse((m) => {
        if ((m as Mesh).isMesh) (m as Mesh).raycast = noRaycast;
      });
      return o;
    });
  }, [clutter]);
  return (
    <>
      {bottles.map((o) => (
        <primitive key={o.name} object={o} />
      ))}
    </>
  );
}
preloadModel("clutter.glb");

export function CentreTable({
  position = [0.2, 0, 3.0],
  rotation = -0.06,
}: {
  position?: [number, number, number];
  rotation?: number;
}) {
  return (
    <group name="centre-table" position={position} rotation-y={rotation}>
      <Optional>
        <TableModel />
        <Bottles />
      </Optional>
    </group>
  );
}
