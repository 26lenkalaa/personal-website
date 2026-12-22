"use client";

import { type ReactNode } from "react";
import { type ThreeElements } from "@react-three/fiber";
import { Color, MeshPhysicalMaterial, MeshStandardMaterial, type Texture } from "three";
import { drawCrestBadge } from "@/lib/crest";
import { C, useCanvasTexture } from "./helpers";
import { Optional } from "./Optional";
import { FABRIC, drawKitName, drawKitNumber } from "./Shirt";
import { crispMaps, preloadModel, useModel } from "./useModel";

/*
 * What each player keeps in his locker besides the matchday shirt: a second
 * garment behind it, things on the hooks and shelf, a folded kit on the seat
 * and the club crest plate under the nameplate. Modelled in Blender
 * (blender/agent-props/locker_kit.py); all positions are locker-local.
 */

// locker-local landmarks (see locker.glb)
const SHELF_TOP = 1.8725;
const SEAT_TOP = 0.541;
const RAIL: [number, number] = [1.8, -0.11]; // y, z of the hanging rail as placed in Lockers.tsx
const HANG_Y = 1.38; // the shirts' hanger origin
const HOOK_Y = 1.607;
const HOOK_Z = 0.125;

const MODELS = ["suit-bag.glb", "dress-shirt.glb", "track-jacket.glb", "headphones-hung.glb", "wash-bag.glb", "towel-roll.glb", "folded-kit.glb", "shinpads.glb", "headphones.glb", "cap.glb", "shirt.glb", "hanger.glb"];
MODELS.forEach(preloadModel);

/** Soft woven fabric: matte, with a little sheen at grazing angles. */
const cloth = (color: string, roughness = 0.85, sheen = 0.4) =>
  // the sheen is the fabric's own colour, lifted, so dark cloth doesn't frost over at the edges
  new MeshPhysicalMaterial({ color, roughness, sheen, sheenRoughness: 0.6, sheenColor: new Color(color).lerp(new Color("#ffffff"), 0.35) });

function Model({ file, tweak, ...props }: { file: string; tweak?: Parameters<typeof useModel>[1] } & ThreeElements["group"]) {
  const object = useModel(file, tweak, { merge: true });
  return (
    <group {...props}>
      <primitive object={object} />
    </group>
  );
}

/**
 * A second hanger on the rail, behind the matchday shirt and a little to one
 * side: it swings back from the rail by `tilt` so it clears the shirt in front.
 */
function OnRail({ x, tilt = 0.08, children }: { x: number; tilt?: number; children: ReactNode }) {
  const pivot = RAIL[0] + 0.02 - HANG_Y;
  return (
    <group position={[x, RAIL[0] + 0.02, RAIL[1]]} rotation-x={tilt}>
      <group position={[0, -pivot, 0]}>{children}</group>
    </group>
  );
}

function WoodHanger() {
  return <Model file="hanger.glb" />;
}

export function SuitBag({ x = -0.12 }: { x?: number }) {
  return (
    <Optional>
      <OnRail x={x} tilt={0.11}>
        <Model
          file="suit-bag.glb"
          tweak={(_, m) => {
            if (m.name === "SuitBag") return cloth("#83878e", 0.88, 0.5);
            if (m.name === "Window") return new MeshPhysicalMaterial({ color: "#d9dce2", roughness: 0.25, clearcoat: 0.6, clearcoatRoughness: 0.2 });
          }}
        />
      </OnRail>
    </Optional>
  );
}

export function DressShirt({ x = 0.11 }: { x?: number }) {
  return (
    <Optional>
      <OnRail x={x}>
        <WoodHanger />
        <Model
          file="dress-shirt.glb"
          tweak={(_, m) => (m.name === "DressShirt" ? cloth("#efeee9", 0.8, 0.5) : undefined)}
        />
      </OnRail>
    </Optional>
  );
}

/** A navy training top: the matchday shirt's cut in navy, with gold trim. */
export function TrainingTop({ x = -0.1 }: { x?: number }) {
  return (
    <Optional>
      <OnRail x={x}>
        <WoodHanger />
        <Model
          file="shirt.glb"
          tweak={(_, m) => {
            if (m.name === "Trim") return cloth("#c9a55a", 0.7, 0.3);
            return cloth("#17255c", 0.8, 0.45);
          }}
        />
      </OnRail>
    </Optional>
  );
}

/** The club tracksuit jacket, hung by its collar loop on the side hook, turned to the room. */
export function TrackJacket({ side = -1 }: { side?: -1 | 1 }) {
  return (
    <Optional>
      <Model
        file="track-jacket.glb"
        position={[side * 0.27, HOOK_Y, HOOK_Z + 0.03]}
        rotation-y={-side * 0.72}
        scale={0.88}
        tweak={(_, m) => {
          if (m.name === "Jacket") return cloth("#16235a", 0.62, 0.55);
          if (m.name === "JacketTrim") return cloth("#efe6cf", 0.75, 0.3);
        }}
      />
    </Optional>
  );
}

/** Over-ear headphones hung by the band on the side hook. */
export function HungHeadphones({ side = 1 }: { side?: -1 | 1 }) {
  return (
    <Optional>
      <Model file="headphones-hung.glb" position={[side * 0.405, HOOK_Y + 0.008, HOOK_Z]} rotation-y={side * -0.35} />
    </Optional>
  );
}

export function WashBag({ x = 0.2 }: { x?: number }) {
  return (
    <Optional>
      <Model
        file="wash-bag.glb"
        position={[x, SHELF_TOP, 0.02]}
        rotation-y={-0.22}
        tweak={(_, m) => (m.name === "WashBag" ? new MeshPhysicalMaterial({ color: "#1b2654", roughness: 0.48, clearcoat: 0.25, clearcoatRoughness: 0.45, sheen: 0.3, sheenColor: "#8d9cd0" }) : undefined)}
      />
    </Optional>
  );
}

export function TowelRoll({ x = -0.2 }: { x?: number }) {
  return (
    <Optional>
      <Model
        file="towel-roll.glb"
        position={[x, SHELF_TOP, 0.04]}
        rotation-y={0.12}
        tweak={(_, m) => (m.name === "Towel" ? cloth("#f1efe8", 1, 0.8) : m.name === "TowelStripe" ? cloth("#1c2b66", 1, 0.6) : undefined)}
      />
    </Optional>
  );
}

/** Shin pads stood on the seat, leaning back against the backrest. */
export function LeaningShinPads({ x = 0.27 }: { x?: number }) {
  return (
    <Optional>
      <Model file="shinpads.glb" position={[x, SEAT_TOP - 0.004, -0.165]} rotation={[-0.32, -0.15, 0.04]} scale={1.15} />
    </Optional>
  );
}

export function ShelfHeadphones() {
  return (
    <Optional>
      <Model file="headphones.glb" position={[0.16, SHELF_TOP, 0]} rotation-y={0.4} />
    </Optional>
  );
}

export function Cap() {
  return (
    <Optional>
      <Model file="cap.glb" position={[0.15, SHELF_TOP, 0]} rotation-y={-0.5} />
    </Optional>
  );
}

/* ------------------------------------------------------------- folded kit */

const FW = 270;
const FD = 200;

/** The top of a folded matchday shirt, back up: collar, name and number, sleeves tucked under. */
function drawFoldedShirt(ctx: CanvasRenderingContext2D, number: number, name: string) {
  ctx.fillStyle = FABRIC;
  ctx.fillRect(0, 0, FW, FD);
  // navy side panels along both folded edges
  ctx.fillStyle = C.navy;
  ctx.globalAlpha = 0.9;
  ctx.fillRect(0, 0, 14, FD);
  ctx.fillRect(FW - 14, 0, 14, FD);
  ctx.globalAlpha = 1;
  // the knit's pinstripes and the soft shading of a fold
  ctx.fillStyle = "rgba(19,34,87,0.03)";
  for (let x = 0; x < FW; x += 6) ctx.fillRect(x, 0, 2.5, FD);
  const g = ctx.createLinearGradient(0, 0, 0, FD);
  g.addColorStop(0, "rgba(19,34,87,0.10)");
  g.addColorStop(0.12, "rgba(19,34,87,0)");
  g.addColorStop(0.85, "rgba(19,34,87,0)");
  g.addColorStop(1, "rgba(19,34,87,0.12)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, FW, FD);
  // the folded sleeve lines either side
  ctx.strokeStyle = "rgba(30,30,40,0.10)";
  ctx.lineWidth = 3;
  for (const x of [52, FW - 52]) {
    ctx.beginPath();
    ctx.moveTo(x, 18);
    ctx.lineTo(x + (x < FW / 2 ? -4 : 4), FD - 6);
    ctx.stroke();
  }
  // the collar at the back edge
  ctx.strokeStyle = C.navy;
  ctx.lineWidth = 9;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(FW / 2 - 46, 2);
  ctx.quadraticCurveTo(FW / 2, 30, FW / 2 + 46, 2);
  ctx.stroke();
  drawKitName(ctx, name, FW / 2, 50, 150, { capHeight: 17 });
  drawKitNumber(ctx, String(number), FW / 2, 122, 96, 130);
}

/** Navy shorts, folded: a white side stripe and the number on the leg. */
function drawFoldedShorts(ctx: CanvasRenderingContext2D, number: number) {
  ctx.fillStyle = "#17245a";
  ctx.fillRect(0, 0, FW, FD);
  ctx.fillStyle = "rgba(255,255,255,0.03)";
  for (let x = 0; x < FW; x += 6) ctx.fillRect(x, 0, 2.5, FD);
  ctx.fillStyle = "#eeebe3";
  ctx.fillRect(FW - 34, 0, 9, FD);
  ctx.fillStyle = C.gold;
  ctx.fillRect(0, 14, FW, 5);
  ctx.save();
  ctx.fillStyle = "#eeebe3";
  ctx.font = `700 34px ${getComputedStyle(document.documentElement).getPropertyValue("--font-barlow").trim() || "sans-serif"}`;
  ctx.textAlign = "center";
  ctx.fillText(String(number), 46, FD - 28);
  ctx.restore();
}

function FoldedLayer({ map, y, rotationY, scale = 1 }: { map: Texture; y: number; rotationY: number; scale?: number }) {
  const object = useModel("folded-kit.glb", () => {
    const m = map.clone();
    m.flipY = false; // glTF UVs
    m.needsUpdate = true;
    return crispMaps(new MeshStandardMaterial({ map: m, roughness: 0.86 }));
  });
  return <primitive object={object} position-y={y} rotation-y={rotationY} scale={[scale, 1, scale]} />;
}

/** A matchday shirt folded on top of navy shorts, left on the seat. */
export function FoldedKit({ number, name, x, turn = 0 }: { number: number; name: string; x: number; turn?: number }) {
  const shirt = useCanvasTexture(FW, FD, (ctx) => drawFoldedShirt(ctx, number, name), undefined, 3);
  const shorts = useCanvasTexture(FW, FD, (ctx) => drawFoldedShorts(ctx, number), undefined, 2);
  return (
    <Optional>
      <group position={[x, SEAT_TOP - 0.006, 0.02]} rotation-y={turn}>
        <FoldedLayer map={shorts} y={0} rotationY={0.05} scale={0.92} />
        <FoldedLayer map={shirt} y={0.031} rotationY={-0.04} />
      </group>
    </Optional>
  );
}

/* ------------------------------------------------------------- crest plate */

const PLATE: [number, number] = [0.2, 0.088];

/** A small brushed plate hung under the nameplate, with the club crest. */
export function CrestPlate({ y, z }: { y: number; z: number }) {
  const tex = useCanvasTexture(320, 148, (ctx, w, h) => {
    // brushed champagne metal
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#e4dccb");
    g.addColorStop(1, "#c9bea6");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 160; i++) {
      ctx.fillStyle = i % 2 ? "rgba(255,255,255,0.05)" : "rgba(80,64,40,0.04)";
      ctx.fillRect(0, (i * 37) % h, w, 1);
    }
    drawCrestBadge(ctx, w / 2, h / 2, 104, { font: getComputedStyle(document.documentElement).getPropertyValue("--font-cormorant").trim() || "serif" });
  }, undefined, 3);
  return (
    <group position={[0, y, z]}>
      {/* the plate's navy backing, a touch bigger so it reads as a frame */}
      <mesh position={[0, 0, -0.004]}>
        <boxGeometry args={[PLATE[0] + 0.012, PLATE[1] + 0.012, 0.008]} />
        <meshPhysicalMaterial color="#1b2a66" roughness={0.45} clearcoat={0.5} clearcoatRoughness={0.25} />
      </mesh>
      <mesh position={[0, 0, 0.0005]}>
        <planeGeometry args={PLATE} />
        <meshStandardMaterial map={tex} roughness={0.5} metalness={0.25} />
      </mesh>
    </group>
  );
}
