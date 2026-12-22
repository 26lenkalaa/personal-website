"use client";

import { useLoader } from "@react-three/fiber";
import { useMemo } from "react";
import { ClampToEdgeWrapping, Color, MeshBasicMaterial, MeshStandardMaterial } from "three";
import { assetUrl } from "@/lib/assets";
import { drawCrestBadge } from "@/lib/crest";
import { SurfaceLoader } from "./loaders";
import { rng, useCanvasTexture } from "./helpers";
import { Hotspot } from "./Hotspot";
import { Sign } from "./Sign";
import { ROOM, TUNNEL } from "./Room";
import { tintFor, useSurface } from "./surfaces";
import { preloadModel, useModel } from "./useModel";
import { Optional } from "./Optional";
import { StadiumScreen } from "./StadiumScreen";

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

// The crest panels' glowing face, in metres: one bay of the wall (between two
// light columns) inside its 3 cm bezel (blender/agent-architecture/tunnel_v3.py).
const PANEL = { width: 0.688, height: 2.0 };
// Where the crest sits on it: centred at eye height (1.45 m; the panel starts 15 cm up).
const PANEL_CREST_Y = (2.15 - 1.45) / PANEL.height;

/** The crest's serif (the motto's), for the initials on its banner. */
const serif = () => getComputedStyle(document.documentElement).getPropertyValue("--font-cormorant").trim() || "Georgia, serif";

/**
 * A backlit crest panel's artwork: deep club navy, lit from behind so it glows
 * softly round the crest, with a fine gold keyline inside the bezel.
 */
function useCrestPanel() {
  const w = 344;
  const h = Math.round((w * PANEL.height) / PANEL.width);
  // the model's UVs run down the panel, to suit a canvas texture's default flip
  return useCanvasTexture(w, h, (ctx) => {
    const cy = h * PANEL_CREST_Y;
    const field = ctx.createLinearGradient(0, 0, 0, h);
    field.addColorStop(0, "#10172f");
    field.addColorStop(PANEL_CREST_Y, "#18213f");
    field.addColorStop(1, "#0d1328");
    ctx.fillStyle = field;
    ctx.fillRect(0, 0, w, h);
    // the light behind the diffuser, strongest behind the crest
    const glow = ctx.createRadialGradient(w / 2, cy, 0, w / 2, cy, w * 1.15);
    glow.addColorStop(0, "rgba(196,204,228,0.3)");
    glow.addColorStop(0.55, "rgba(150,162,200,0.1)");
    glow.addColorStop(1, "rgba(150,162,200,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#b8975a";
    ctx.lineWidth = 5;
    ctx.strokeRect(16, 16, w - 32, h - 32);
    drawCrestBadge(ctx, w / 2, cy, w * 0.66, { font: serif() });
  });
}

/**
 * The light bars' diffuser: brightest at the front corner of each column,
 * falling off across its sides and towards both ends, so it reads as light
 * through frosted acrylic rather than a painted stripe.
 */
function useLightBar() {
  return useCanvasTexture(32, 128, (ctx, w, h) => {
    const across = ctx.createLinearGradient(0, 0, w, 0);
    across.addColorStop(0, "#ffffff");
    across.addColorStop(1, "#a8a8a8");
    ctx.fillStyle = across;
    ctx.fillRect(0, 0, w, h);
    const along = ctx.createLinearGradient(0, 0, 0, h);
    along.addColorStop(0, "#b4b4b4");
    along.addColorStop(0.07, "#ffffff");
    along.addColorStop(0.93, "#ffffff");
    along.addColorStop(1, "#b4b4b4");
    ctx.globalCompositeOperation = "multiply";
    ctx.fillStyle = along;
    ctx.fillRect(0, 0, w, h);
  }, undefined, 1);
}

/** The crest badge over the exit: the drawing fills the canvas, which the badge's outline matches. */
function useExitBadge() {
  const w = 240;
  return useCanvasTexture(w, w * 1.2, (ctx) => {
    // outside the outline the gold of its rim, so the edge filters cleanly
    ctx.fillStyle = "#c9a55a";
    ctx.fillRect(0, 0, w, w * 1.2);
    drawCrestBadge(ctx, w / 2, w * 0.6, w, { font: serif() });
  });
}

/**
 * The tunnel, modelled and lit in Blender (blender/agent-architecture/tunnel_v3.py):
 * club-navy quilted padding in bays between backlit light columns, a navy
 * band along the top of each wall with a gold edge line running to the exit,
 * a light bar across the ceiling over each pair of columns, two backlit crest
 * panels, and the crest between gold rules over the exit. The padding, band,
 * ceiling and floor show their baked light (light columns, ceiling bars and
 * the floodlit pitch); the lights and panels glow unlit, and only the gold
 * is lit live. Nothing here casts shadows: it all sits behind the back wall.
 */
function TunnelModel() {
  // the vinyl grain, about 30 cm a repeat (the padding's UVs are in metres)
  const vinyl = useSurface("vinyl", [1 / 0.3, 1 / 0.3]);
  const panel = useCrestPanel();
  const badge = useExitBadge();
  const bar = useLightBar();
  const object = useModel("tunnel.glb", (mesh, mat) => {
    mesh.castShadow = false;
    mesh.receiveShadow = false;
    // the ceiling bars and the grazing lines over the padding brighter than the
    // frosted columns, all warm like the room's downlights
    if (mat.name === "LED" || mat.name === "LEDGraze") return new MeshBasicMaterial({ name: "LED", color: new Color(1.0, 0.94, 0.84) });
    if (mat.name.startsWith("LEDColumn")) return new MeshBasicMaterial({ name: "LEDColumn", map: bar, color: new Color(0.66, 0.61, 0.54) });
    if (mat.name === "LEDCrest") return new MeshBasicMaterial({ name: "LEDCrest", map: panel, color: new Color(1.1, 1.1, 1.1) });
    if (mat.name === "LEDBadge") return new MeshBasicMaterial({ name: "LEDBadge", map: badge, color: new Color(1.1, 1.1, 1.1) });
    // leather: the photographed vinyl grain, tinted to the padding's navy (drawn with its baked light)
    if (mat.name === "WallPad") {
      mat.color = tintFor("vinyl", `#${mat.color.getHexString()}`);
      mat.map = vinyl.map ?? null;
    }
    // mirror-polished gold reflects the dark tunnel and reads as black; satin reads as gold
    if (mat.name === "PortalGold") return new MeshStandardMaterial({ name: "PortalGold", color: mat.color, metalness: 1, roughness: 0.34, envMapIntensity: 2 });
  }, { merge: true, light: "tunnel" });
  return <primitive object={object} />;
}
preloadModel("tunnel.glb");

export function Tunnel() {
  const h = TUNNEL.height;
  return (
    <Hotspot href="/contact" label="the tunnel" position={[TUNNEL.x, 0, ROOM.BACK]} labelPosition={[0, h + 0.7, 0.4]}>
      {/* Inside the hotspot, like the other signs, so clicking it opens Contact too. */}
      <Sign text="CONTACT" width={1.3} height={0.26} position={[0, 2.8, 0.03]} />
      <Optional>
        <TunnelModel />
      </Optional>
      <Stadium />
      <StadiumScreen z={-LEN} />
    </Hotspot>
  );
}
