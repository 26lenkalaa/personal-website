"use client";

import { RoundedBox } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { MeshStandardMaterial, type Group, type Texture } from "three";
import { site } from "@/content/site";
import { C, display, springOut, text, useCanvasTexture, useEased, useIsAt } from "./helpers";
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
    ctx.font = display(48);
    ctx.textBaseline = "middle";
    ctx.fillText("4-3-3", w * PITCH.x, h * 0.05);
    ctx.font = text(30, 500);
    ctx.fillStyle = "rgba(19,34,87,0.55)";
    ctx.fillText("Starting XI · the tools I use most", w * PITCH.x + 170, h * 0.05 + 2);

    const px = w * PITCH.x;
    const py = h * PITCH.y;
    const pw = w * PITCH.w;
    const ph = h * PITCH.h;
    // mowed pitch
    for (let i = 0; i < 12; i++) {
      ctx.fillStyle = i % 2 ? "#2f8f52" : "#348f55";
      ctx.fillRect(px + (pw * i) / 12, py, pw / 12 + 1, ph);
    }
    ctx.fillStyle = "#3a9c5d";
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

    // marker run, drawn by hand in white
    ctx.setLineDash([22, 16]);
    ctx.lineWidth = 6;
    ctx.strokeStyle = "rgba(255,255,255,0.95)";
    ctx.beginPath();
    ctx.moveTo(px + pw * 0.46, py + ph * 0.73);
    ctx.bezierCurveTo(px + pw * 0.56, py + ph * 0.95, px + pw * 0.7, py + ph * 0.9, px + pw * 0.76, py + ph * 0.6);
    ctx.stroke();
    ctx.setLineDash([]);
    const ax = px + pw * 0.76;
    const ay = py + ph * 0.6;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax - 26, ay + 18);
    ctx.moveTo(ax, ay);
    ctx.lineTo(ax + 6, ay + 30);
    ctx.stroke();

    // skill labels under each magnet
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.font = text(28, 700);
    FORMATION.forEach(([fx, fy], i) => {
      const label = site.skills[i] ?? "";
      const x = px + pw * fx;
      const y = py + ph * fy + 52;
      const tw = ctx.measureText(label).width + 22;
      ctx.fillStyle = "rgba(8,20,48,0.72)";
      ctx.beginPath();
      ctx.roundRect(x - tw / 2, y - 18, tw, 36, 18);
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
        <Sign text="RESUME" width={0.96} height={0.22} position={[0, CENTER_Y + BH / 2 + 0.17, 0.02]} />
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
