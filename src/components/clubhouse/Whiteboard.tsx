"use client";

import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { MeshStandardMaterial, type Group, type Texture } from "three";
import { site } from "@/content/site";
import { C, display, springOut, useCanvasTexture, useEased, useIsAt } from "./helpers";
import { Hotspot } from "./Hotspot";
import { Sign } from "./Sign";
import { crispMaps, preloadModel, useModel } from "./useModel";
import { Optional } from "./Optional";

const BW = 1.6;
const BH = 1.03;
const CENTER_Y = 1.36;
// Far enough off the wall that the feet and all four wheels clear it.
export const BOARD_POS: [number, number, number] = [4.35, 0, -1.3];
export const BOARD_ROT = -(Math.PI / 2 - 0.25);

// 4-3-3, attacking to the right. [x, y] as fractions of the pitch.
const FORMATION: [number, number][] = [
  [0.07, 0.5],
  [0.24, 0.16], [0.21, 0.39], [0.21, 0.61], [0.24, 0.84],
  [0.46, 0.27], [0.42, 0.5], [0.46, 0.73],
  [0.72, 0.18], [0.78, 0.5], [0.72, 0.82],
];
// The pitch print sits inside a white margin on the board.
const PITCH = { x: 0.04, y: 0.1, w: 0.92, h: 0.84 };

function usePitchTexture() {
  return useCanvasTexture(1600, 1028, (ctx, w, h) => {
    // white magnetic board
    ctx.fillStyle = "#f4f6f8";
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = C.navy;
    ctx.font = display(52, 700);
    ctx.textBaseline = "middle";
    ctx.letterSpacing = "2px";
    ctx.fillText("4-3-3", w * PITCH.x, h * 0.05);
    // big and dark enough to read from across the room
    ctx.font = display(40, 600);
    ctx.letterSpacing = "3px";
    ctx.fillStyle = "rgba(19,34,87,0.85)";
    ctx.fillText("POSITIONAL PLAY · THE TOOLS I USE MOST", w * PITCH.x + 150, h * 0.05 + 2);
    ctx.letterSpacing = "0px";

    const px = w * PITCH.x;
    const py = h * PITCH.y;
    const pw = w * PITCH.w;
    const ph = h * PITCH.h;
    // mowed pitch
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 ? "#3c7d55" : "#418358";
      ctx.fillRect(px + (pw * i) / 12, py, pw / 12 + 1, ph);
    }
    ctx.fillStyle = "#468a5d";
    for (let i = 0; i < 12; i += 2) ctx.fillRect(px + (pw * i) / 12, py, pw / 12, ph);

    ctx.strokeStyle = "rgba(255,255,255,0.9)";
    ctx.lineWidth = 5;
    ctx.strokeRect(px + 10, py + 10, pw - 20, ph - 20);
    ctx.beginPath();
    ctx.moveTo(px + pw / 2, py + 10);
    ctx.lineTo(px + pw / 2, py + ph - 10);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(px + pw / 2, py + ph / 2, 95, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.beginPath();
    ctx.arc(px + pw / 2, py + ph / 2, 7, 0, Math.PI * 2);
    ctx.fill();
    for (const side of [0, 1]) {
      const edge = side ? px + pw - 10 : px + 10;
      const dir = side ? -1 : 1;
      ctx.strokeRect(side ? edge - 200 : edge, py + ph / 2 - 200, 200, 400);
      ctx.strokeRect(side ? edge - 75 : edge, py + ph / 2 - 95, 75, 190);
      ctx.beginPath();
      ctx.arc(edge + dir * 140, py + ph / 2, 90, side ? Math.PI / 2 + 0.93 : -0.93, side ? (3 * Math.PI) / 2 - 0.93 : 0.93);
      ctx.stroke();
    }

    // ---- the coach's markings, in navy dry-wipe marker ----
    const at = (name: string): [number, number] => {
      const i = site.skills.indexOf(name);
      const [fx, fy] = FORMATION[Math.max(0, i)];
      return [px + pw * fx, py + ph * fy];
    };
    const marker = "rgba(14,24,62,0.88)";
    const head = (x: number, y: number, angle: number, size = 26) => {
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x - size * Math.cos(angle - 0.45), y - size * Math.sin(angle - 0.45));
      ctx.moveTo(x, y);
      ctx.lineTo(x - size * Math.cos(angle + 0.45), y - size * Math.sin(angle + 0.45));
      ctx.stroke();
    };
    // a hand-drawn line between two points, bowed a little, stopping short of the magnets
    const lane = (a: [number, number], b: [number, number], bow: number, dashed: boolean) => {
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      const ux = dx / len;
      const uy = dy / len;
      const s0: [number, number] = [a[0] + ux * 46, a[1] + uy * 46];
      const s1: [number, number] = [b[0] - ux * 50, b[1] - uy * 50];
      const cx = (s0[0] + s1[0]) / 2 - uy * bow;
      const cy = (s0[1] + s1[1]) / 2 + ux * bow;
      ctx.setLineDash(dashed ? [18, 14] : []);
      ctx.beginPath();
      ctx.moveTo(s0[0], s0[1]);
      ctx.quadraticCurveTo(cx, cy, s1[0], s1[1]);
      ctx.stroke();
      ctx.setLineDash([]);
      head(s1[0], s1[1], Math.atan2(s1[1] - cy, s1[0] - cx));
    };
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    // the press: a shaded zone high up the pitch
    ctx.save();
    const zx = px + pw * 0.62;
    const zy = py + ph * 0.08;
    const zw = pw * 0.33;
    const zh = ph * 0.84;
    ctx.fillStyle = "rgba(201,165,90,0.22)";
    ctx.fillRect(zx, zy, zw, zh);
    ctx.beginPath();
    ctx.rect(zx, zy, zw, zh);
    ctx.clip();
    ctx.strokeStyle = "rgba(201,165,90,0.4)";
    ctx.lineWidth = 3;
    for (let k = -zh; k < zw; k += 26) {
      ctx.beginPath();
      ctx.moveTo(zx + k, zy);
      ctx.lineTo(zx + k + zh, zy + zh);
      ctx.stroke();
    }
    ctx.restore();
    ctx.strokeStyle = "rgba(160,120,40,0.85)";
    ctx.lineWidth = 4;
    ctx.setLineDash([14, 10]);
    ctx.strokeRect(zx, zy, zw, zh);
    ctx.setLineDash([]);
    // the opposition, as marker crosses in their half
    ctx.strokeStyle = marker;
    ctx.lineWidth = 6;
    for (const [fx, fy] of [[0.6, 0.38], [0.6, 0.62], [0.66, 0.5], [0.86, 0.3], [0.86, 0.7], [0.9, 0.5]] as const) {
      const x = px + pw * fx;
      const y = py + ph * fy;
      ctx.beginPath();
      ctx.moveTo(x - 13, y - 13);
      ctx.lineTo(x + 13, y + 13);
      ctx.moveTo(x + 13, y - 13);
      ctx.lineTo(x - 13, y + 13);
      ctx.stroke();
    }
    // tiki-taka: short passing triangles all over the pitch, a rondo round the
    // midfield three, full-backs high and wide, and a false 9 dropping in
    const tri = (a: string, b: string, c: string) => {
      const p = [at(a), at(b), at(c)];
      ctx.setLineDash([10, 10]);
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(p[0][0], p[0][1]);
      ctx.lineTo(p[1][0], p[1][1]);
      ctx.lineTo(p[2][0], p[2][1]);
      ctx.closePath();
      ctx.stroke();
      ctx.setLineDash([]);
    };
    ctx.strokeStyle = "rgba(14,24,62,0.7)";
    tri("SQL", "PostgreSQL", "Python");
    tri("PostgreSQL", "pandas", "Python");
    tri("SQLite", "pandas", "FastAPI");
    tri("Python", "React", "Next.js");
    tri("pandas", "FastAPI", "Next.js");
    // the rondo: a circle of short passes round the midfield three
    {
      const m = [at("Python"), at("pandas"), at("FastAPI")];
      const cx0 = (m[0][0] + m[1][0] + m[2][0]) / 3;
      const cy0 = (m[0][1] + m[1][1] + m[2][1]) / 3;
      ctx.strokeStyle = marker;
      ctx.lineWidth = 5;
      ctx.setLineDash([16, 12]);
      ctx.beginPath();
      ctx.ellipse(cx0, cy0, 150, 205, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = marker;
    ctx.lineWidth = 6;
    // the false 9 drops off the front line into the hole
    lane(at("Next.js"), [px + pw * 0.6, py + ph * 0.5], 30, true);
    // full-backs push up the wings, high and wide
    lane(at("SQL"), [px + pw * 0.5, py + ph * 0.07], -20, false);
    lane(at("GitHub Actions"), [px + pw * 0.5, py + ph * 0.93], 20, false);
    // the coach's notes, in marker
    ctx.fillStyle = marker;
    ctx.font = `600 40px ${getComputedStyle(document.documentElement).getPropertyValue("--font-barlow").trim() || "cursive"}`;
    ctx.textAlign = "left";
    ctx.textBaseline = "alphabetic";
    ctx.save();
    ctx.translate(zx + 20, zy + 52);
    ctx.rotate(-0.04);
    ctx.fillText("WIN IT BACK IN 6s", 0, 0);
    ctx.restore();
    ctx.save();
    // in the white margin under the pitch, where marker reads best
    ctx.translate(px + pw * 0.2, h * 0.988);
    ctx.rotate(-0.02);
    ctx.font = ctx.font.replace("40px", "34px");
    ctx.fillText("tiki-taka: pass, move, triangles. Data → model → product.", 0, 0);
    ctx.restore();

    // skill labels under each magnet
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = display(42, 700);
    ctx.letterSpacing = "1px";
    FORMATION.forEach(([fx, fy], i) => {
      const label = site.skills[i] ?? "";
      const x = px + pw * fx;
      const y = py + ph * fy + 60;
      const tw = ctx.measureText(label).width + 28;
      ctx.fillStyle = "rgba(8,20,48,0.86)";
      ctx.beginPath();
      ctx.roundRect(x - tw / 2, y - 25, tw, 50, 5);
      ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.fillText(label, x, y + 1);
    });
  });
}

/** A round player magnet with its shirt number on top. */
function Magnet({ number, keeper, position }: { number: number; keeper: boolean; position: [number, number, number] }) {
  const top = useCanvasTexture(128, 128, (ctx, w) => {
    ctx.fillStyle = keeper ? C.gold : C.navy;
    ctx.beginPath();
    ctx.arc(w / 2, w / 2, w / 2, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "rgba(255,255,255,0.85)";
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(w / 2, w / 2, w / 2 - 10, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#fff";
    ctx.font = display(58);
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(String(number), w / 2, w / 2 + 3);
  });
  return (
    <group position={position} rotation-x={Math.PI / 2}>
      <Optional>
        <MagnetModel top={top} keeper={keeper} />
      </Optional>
    </group>
  );
}

/**
 * The magnet, modelled in Blender (the `Magnet` node in board-props.glb): a
 * domed body on a dark base, with the number printed on top. Its top's UVs
 * match the number canvas as drawn, so no flip.
 */
function MagnetModel({ top, keeper }: { top: Texture; keeper: boolean }) {
  const object = useModel("board-props.glb", (mesh) => {
    if (mesh.name === "MagnetTop") return crispMaps(new MeshStandardMaterial({ map: top, roughness: 0.35 }));
    if (mesh.name === "MagnetBody") return new MeshStandardMaterial({ color: keeper ? C.gold : C.navy, roughness: 0.35 });
  });
  const magnet = useMemo(() => object.getObjectByName("Magnet")!.clone(), [object]);
  return <primitive object={magnet} />;
}

/** Marker pens and a felt eraser on the board's tray, modelled in Blender. */
function TrayProps() {
  // the magnet template sits at the origin here; each Magnet uses its own copy
  const object = useModel("board-props.glb", (mesh) => (mesh.name.startsWith("Magnet") ? null : undefined));
  return <primitive object={object} />;
}
preloadModel("board-props.glb");

function BoardModel({ tex }: { tex: Texture }) {
  const object = useModel("whiteboard.glb", (mesh, mat) => {
    if (mesh.name !== "Board") return;
    // the pitch; the model's UVs match three's plane, so no flip
    return crispMaps(new MeshStandardMaterial({ map: tex, roughness: mat.roughness, metalness: 0 }));
  }, { merge: true, light: "whiteboard" });
  return <primitive object={object} />;
}
preloadModel("whiteboard.glb");

function Frame() {
  const alu = { color: "#c5cbd5", metalness: 0.85, roughness: 0.35 } as const;
  const postX = BW / 2 + 0.07;
  const postH = CENTER_Y + BH / 2 + 0.12;
  return (
    <>
      {/* side posts of a mobile whiteboard frame, with pivot knobs */}
      {[-1, 1].map((s) => (
        <group key={s} position={[s * postX, 0, 0]}>
          <RoundedBox args={[0.045, postH, 0.045]} radius={0.012} position={[0, postH / 2, 0]} castShadow>
            <meshStandardMaterial {...alu} />
          </RoundedBox>
          <mesh position={[-s * 0.035, CENTER_Y, 0]} rotation-z={Math.PI / 2}>
            <cylinderGeometry args={[0.022, 0.022, 0.03, 20]} />
            <meshStandardMaterial color="#1a1f2b" roughness={0.5} />
          </mesh>
          {/* T-foot with two casters */}
          <RoundedBox args={[0.05, 0.04, 0.62]} radius={0.012} position={[0, 0.09, 0]} castShadow>
            <meshStandardMaterial {...alu} />
          </RoundedBox>
          {[-0.27, 0.27].map((z) => (
            <group key={z} position={[0, 0, z]}>
              <mesh position={[0, 0.055, 0]}>
                <boxGeometry args={[0.03, 0.03, 0.03]} />
                <meshStandardMaterial color="#2a2f3a" metalness={0.6} roughness={0.4} />
              </mesh>
              <mesh position={[0, 0.03, 0]} rotation-z={Math.PI / 2}>
                <cylinderGeometry args={[0.03, 0.03, 0.022, 20]} />
                <meshStandardMaterial color="#14171f" roughness={0.6} />
              </mesh>
            </group>
          ))}
        </group>
      ))}
      {/* low crossbar between the feet */}
      <mesh position={[0, 0.3, 0]} rotation-z={Math.PI / 2}>
        <cylinderGeometry args={[0.014, 0.014, postX * 2, 16]} />
        <meshStandardMaterial {...alu} />
      </mesh>
    </>
  );
}

/** A coaching board on wheels. On the Resume page it rolls a little closer. */
export function Whiteboard() {
  const tex = usePitchTexture();
  const t = useEased(useIsAt("/resume"), 2.6);
  const ref = useRef<Group>(null);
  useFrame(() => {
    if (ref.current) ref.current.position.z = springOut(t.current) * 0.5;
  });

  return (
    <Hotspot
      href="/resume"
      label="tactics board"
     
      position={BOARD_POS}
      rotation={[0, BOARD_ROT, 0]}
      // in the board's own plane, so its arrow points at the sign and board
      labelPosition={[0, CENTER_Y + BH / 2 + 0.42, 0.05]}
    >
      <group ref={ref}>
        {/* stand, casters, trim, tray and board face: modelled in Blender */}
        <Optional fallback={<Frame />}>
          <BoardModel tex={tex} />
        </Optional>
        {/* resting on the board's top rail (its bottom edge ~1 cm above the board), not hovering over it */}
        <Sign text="RESUME" width={0.86} height={0.2} position={[0, CENTER_Y + BH / 2 + 0.1 + 0.012, 0.02]} />
        <group position={[0, CENTER_Y, 0]}>
          {FORMATION.map(([fx, fy], i) => {
            const x = (PITCH.x + PITCH.w * fx - 0.5) * BW;
            const y = (0.5 - (PITCH.y + PITCH.h * fy)) * BH;
            return <Magnet key={i} number={i + 1} keeper={i === 0} position={[x, y, 0.03]} />;
          })}
          {/* markers and an eraser on the model's tray */}
          <Optional>
            <TrayProps />
          </Optional>
        </group>
      </group>
    </Hotspot>
  );
}
