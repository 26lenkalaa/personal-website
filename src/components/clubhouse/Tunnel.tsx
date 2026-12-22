"use client";

import { useLoader } from "@react-three/fiber";
import { useMemo } from "react";
import { AdditiveBlending, ClampToEdgeWrapping, Color, MeshBasicMaterial, MeshStandardMaterial, type Texture } from "three";
import { assetUrl } from "@/lib/assets";
import { SurfaceLoader } from "./loaders";
import { rng, useCanvasTexture, useGlowTexture } from "./helpers";
import { Hotspot } from "./Hotspot";
import { Sign } from "./Sign";
import { ROOM, TUNNEL } from "./Room";
import { preloadModel, useModel } from "./useModel";
import { Optional } from "./Optional";

const LEN = 5;

/**
 * The view at the end of the tunnel: a floodlit night match, rendered in
 * Cycles (blender/agent-architecture/stadium_view.py). The painted version
 * stands in while it loads, or if it can't.
 */
function Stadium() {
  return (
    <Optional fallback={<PaintedStadium />}>
      <PhotoStadium />
    </Optional>
  );
}

function PhotoStadium() {
  const loaded = useLoader(SurfaceLoader, assetUrl("/textures/stadium-color.webp"));
  const map = useMemo(() => {
    const t = loaded.clone();
    t.flipY = true; // a plain picture on a plane, not a glTF map
    t.wrapS = t.wrapT = ClampToEdgeWrapping;
    t.needsUpdate = true;
    return t;
  }, [loaded]);
  return (
    <mesh position={[0, TUNNEL.height / 2, -LEN]}>
      <planeGeometry args={[TUNNEL.width, TUNNEL.height]} />
      <meshBasicMaterial map={map} color={[1.15, 1.15, 1.15]} toneMapped={false} />
    </mesh>
  );
}

/** The old painted backdrop. */
function PaintedStadium() {
  const tex = useCanvasTexture(768, 1024, (ctx, w, h) => {
    const horizon = h * 0.58;
    const sky = ctx.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, "#0d1a45");
    sky.addColorStop(1, "#5b79c9");
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, horizon);
    // stands, under a roof whose lit fascia catches the floodlights
    const top = (x: number) => h * 0.3 + (x / w) * h * 0.04;
    ctx.fillStyle = "#152455";
    ctx.beginPath();
    ctx.moveTo(0, h * 0.3);
    ctx.lineTo(w, h * 0.34);
    ctx.lineTo(w, horizon);
    ctx.lineTo(0, horizon);
    ctx.fill();
    // crowd: rows of small figures in club colours, one batched path per colour
    // (a scatter of single dots read as snow from the tunnel)
    const r = rng(31);
    const palette = [
      "rgba(245,247,251,0.5)",
      "rgba(32,52,122,0.95)",
      "rgba(22,36,92,0.95)",
      "rgba(150,172,228,0.45)",
      "rgba(196,168,146,0.32)",
      "rgba(96,78,70,0.4)",
    ];
    const paths = palette.map(() => new Path2D());
    for (let y = h * 0.3 + 10; y < horizon - 16; y += 4.6) {
      for (let x = r() * 3; x < w; x += 3.1 + r() * 0.8) {
        const yy = y + (x / w) * h * 0.04;
        if (yy > horizon - 16 || r() < 0.12) continue;
        const k = r();
        const i = k < 0.3 ? 0 : k < 0.55 ? 1 : k < 0.72 ? 2 : k < 0.84 ? 3 : k < 0.93 ? 4 : 5;
        paths[i].rect(x, yy + (r() - 0.5) * 1.2, 2.2, 2.8);
      }
    }
    palette.forEach((c, i) => {
      ctx.fillStyle = c;
      ctx.fill(paths[i]);
    });
    // the upper tier sits in the roof's shadow
    const shadow = ctx.createLinearGradient(0, h * 0.3, 0, horizon);
    shadow.addColorStop(0, "rgba(8,14,40,0.55)");
    shadow.addColorStop(0.45, "rgba(8,14,40,0.15)");
    shadow.addColorStop(1, "rgba(8,14,40,0)");
    ctx.fillStyle = shadow;
    ctx.fill(new Path2D(`M0 ${h * 0.3} L${w} ${h * 0.34} L${w} ${horizon} L0 ${horizon} Z`));
    // a concourse gap between the tiers
    ctx.strokeStyle = "rgba(8,14,40,0.6)";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(0, h * 0.44);
    ctx.lineTo(w, h * 0.44 + h * 0.025);
    ctx.stroke();
    // roof edge and its lit fascia
    ctx.fillStyle = "#0b1433";
    ctx.beginPath();
    ctx.moveTo(0, h * 0.285);
    ctx.lineTo(w, h * 0.327);
    ctx.lineTo(w, top(w) + 4);
    ctx.lineTo(0, top(0) + 4);
    ctx.fill();
    ctx.strokeStyle = "rgba(200,214,250,0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, top(0) + 4);
    ctx.lineTo(w, top(w) + 4);
    ctx.stroke();
    // advertising boards along the touchline
    ctx.fillStyle = "#0f1c4a";
    ctx.fillRect(0, horizon - 14, w, 14);
    ctx.fillStyle = "rgba(205,218,255,0.32)";
    for (let x = 6; x < w; x += 96) ctx.fillRect(x, horizon - 10, 60, 6);
    // floodlights: small and soft, not a white blob
    for (const x of [w * 0.12, w * 0.88]) {
      const glow = ctx.createRadialGradient(x, h * 0.12, 0, x, h * 0.12, 110);
      glow.addColorStop(0, "rgba(235,242,255,0.75)");
      glow.addColorStop(1, "rgba(235,242,255,0)");
      ctx.fillStyle = glow;
      ctx.fillRect(x - 110, 0, 220, h * 0.3);
      ctx.fillStyle = "rgba(245,248,255,0.9)";
      ctx.fillRect(x - 28, h * 0.11, 56, 18);
    }
    // pitch with mowing stripes in perspective
    for (let i = 0; i < 10; i++) {
      const y0 = horizon + ((h - horizon) * (i / 10) ** 1.6);
      const y1 = horizon + ((h - horizon) * ((i + 1) / 10) ** 1.6);
      ctx.fillStyle = i % 2 ? "#2f8a52" : "#287a48";
      ctx.fillRect(0, y0, w, y1 - y0 + 1);
    }
    // mown grass: fine light and dark flecks, so the stripes aren't flat paint
    for (const c of ["rgba(255,255,255,0.05)", "rgba(0,30,10,0.08)"]) {
      ctx.fillStyle = c;
      ctx.beginPath();
      for (let i = 0; i < 6000; i++) {
        const y = horizon + (h - horizon) * r() ** 0.8;
        ctx.rect(r() * w, y, 1 + ((y - horizon) / (h - horizon)) * 2, 1);
      }
      ctx.fill();
    }
    // floodlit haze hanging over the far side of the pitch
    const haze = ctx.createLinearGradient(0, horizon - 120, 0, horizon + 140);
    haze.addColorStop(0, "rgba(200,215,255,0)");
    haze.addColorStop(0.5, "rgba(200,215,255,0.22)");
    haze.addColorStop(1, "rgba(200,215,255,0)");
    ctx.fillStyle = haze;
    ctx.fillRect(0, horizon - 120, w, 260);
    ctx.strokeStyle = "rgba(255,255,255,0.8)";
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(0, horizon + 12);
    ctx.lineTo(w, horizon + 12);
    ctx.stroke();
  });
  return (
    <mesh position={[0, TUNNEL.height / 2, -LEN]}>
      <planeGeometry args={[TUNNEL.width, TUNNEL.height]} />
      <meshBasicMaterial map={tex} color={[1.05, 1.05, 1.05]} toneMapped={false} />
    </mesh>
  );
}

/** Soft light spilling in from the pitch. */
function LightSpill() {
  const tex = useCanvasTexture(256, 256, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h, 0, w / 2, h, h);
    g.addColorStop(0, "rgba(220,235,255,0.55)");
    g.addColorStop(1, "rgba(220,235,255,0)");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  });
  return (
    <>
      {/* one veil, near the pitch end: three stacked veils turned the whole corridor milky */}
      <mesh position={[0, TUNNEL.height / 2, -4.1]}>
        <planeGeometry args={[TUNNEL.width, TUNNEL.height]} />
        <meshBasicMaterial map={tex} transparent blending={AdditiveBlending} depthWrite={false} opacity={0.12} />
      </mesh>
    </>
  );
}

/**
 * The portal, corridor and fittings, modelled in Blender: the navy portal with
 * its steel trim and gold pinstripe, padded walls, ribs, a ribbed rubber floor,
 * ceiling lights and floor guide lights. The lights glow unlit, and the floor
 * keeps its painted light (brightening towards the pitch), as before: real
 * lights in here were computed for every surface in the room.
 */
function TunnelModel({ floorLight }: { floorLight: Texture }) {
  const object = useModel("tunnel.glb", (mesh, mat) => {
    mesh.receiveShadow = true;
    // the recessed LED lines in the ceiling glow flat and warm
    if (mat.name === "LED") {
      mesh.castShadow = false;
      return new MeshBasicMaterial({ color: new Color(1.0, 0.95, 0.86), toneMapped: false });
    }
    // same UVs as the old floor plane, so the canvas keeps its default flip
    if (mesh.name === "Floor") return new MeshBasicMaterial({ map: floorLight });
    // mirror-polished gold reflects the dark room and reads as black; satin reads as gold
    // the padded walls and panels a less electric navy, nearer the room's own
    if (mat.name === "Padding" || mat.name === "WallNavy") mat.color.lerp(new Color(0.034, 0.03, 0.03), 0.5);
    if (mat.name === "PortalGold") return new MeshStandardMaterial({ color: mat.color, metalness: 1, roughness: 0.34, envMapIntensity: 2 });
  }, { merge: true, light: "tunnel" });
  return <primitive object={object} />;
}
preloadModel("tunnel.glb");

export function Tunnel() {
  const { width: w, height: h } = TUNNEL;
  const ribs = Array.from({ length: 6 }, (_, i) => -0.5 - i * 0.8);
  // the corridor floor, brightening towards the floodlit pitch at the far end
  const floorLight = useCanvasTexture(
    64,
    512,
    (ctx, cw, ch) => {
      const g = ctx.createLinearGradient(0, 0, 0, ch);
      g.addColorStop(0, "#5d6a8a"); // far end, by the pitch
      g.addColorStop(0.45, "#2a3247");
      g.addColorStop(1, "#161c2c"); // near the room
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, cw, ch);
      // darker along both walls
      const side = ctx.createLinearGradient(0, 0, cw, 0);
      side.addColorStop(0, "rgba(4,6,16,0.5)");
      side.addColorStop(0.25, "rgba(4,6,16,0)");
      side.addColorStop(0.75, "rgba(4,6,16,0)");
      side.addColorStop(1, "rgba(4,6,16,0.5)");
      ctx.fillStyle = side;
      ctx.fillRect(0, 0, cw, ch);
    },
    undefined,
    1,
  );
  const glow = useGlowTexture();
  return (
    <Hotspot href="/contact" label="the tunnel" position={[TUNNEL.x, 0, ROOM.BACK]} labelPosition={[0, h + 0.7, 0.4]}>
      {/* Inside the hotspot, like the other signs, so clicking it opens Contact too. */}
      <Sign text="CONTACT" width={1.3} height={0.26} position={[0, 2.8, 0.03]} />
      {/* portal, trim, corridor, ribs and lights: modelled in Blender */}
      <Optional>
        <TunnelModel floorLight={floorLight} />
      </Optional>
      {/* the light each ceiling fitting throws on the ceiling around it */}
      {ribs.map((z) => (
        <group key={z} position={[0, 0, z]}>
          {[-1, 1].map((side) => (
            <mesh key={side} position={[0, h - 0.003, side * 0.16]} rotation-x={Math.PI / 2} rotation-z={side > 0 ? Math.PI : 0}>
              <planeGeometry args={[w - 0.3, 0.3]} />
              <meshBasicMaterial map={glow} color="#cdd9ff" transparent opacity={0.12} blending={AdditiveBlending} depthWrite={false} />
            </mesh>
          ))}
        </group>
      ))}
      <LightSpill />
      <Stadium />
    </Hotspot>
  );
}
