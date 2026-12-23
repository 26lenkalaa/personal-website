"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef } from "react";
import { AdditiveBlending, BufferAttribute, Color, MeshBasicMaterial, PlaneGeometry, type Mesh } from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { site } from "@/content/site";
import { drawCrestBadge } from "@/lib/crest";
import { C, prefersReducedMotion, text, useCanvasTexture, useIsAt } from "./helpers";
import { ROOM } from "./Room";

/**
 * The big screen at the top of the far stand, seen through the end of the
 * tunnel, in metres on the stadium picture's plane (x from the tunnel's axis,
 * y up from the floor): under the roof's floodlights, over the back rows of
 * the upper tier (the picture is 1.2 x 2.5 m; the exit shows its middle 0.96 m).
 */
export const SCREEN = { width: 0.8, height: 0.3, y: 1.74 };

// The face is drawn in these units, on canvases 1.25x as fine: about 1250
// texels across, as many as it covers on a high-density screen up close.
const W = 1000;
const H = Math.round((W * SCREEN.height) / SCREEN.width);
const SHARPNESS = 1.25;
const CREAM = "#f4eee0";
const GOLD = "#dcb865";

// The walk-out: the screen lights up once the camera, walking the visitor down
// the tunnel to Contact, is this far along the corridor (world z).
const LIGHT_AT = ROOM.BACK - 1.1;
// how long it takes to go dark again after leaving Contact (s)
const FADE_OUT = 0.45;

const serif = () => getComputedStyle(document.documentElement).getPropertyValue("--font-cormorant").trim() || "Georgia, serif";

/** The lit screen's background: club navy, a gold keyline, a lighter band behind the crest. */
function useBackdrop() {
  return useCanvasTexture(W, H, (ctx, w, h) => {
    const field = ctx.createLinearGradient(0, 0, 0, h);
    field.addColorStop(0, "#15265f");
    field.addColorStop(1, "#0b153b");
    ctx.fillStyle = field;
    ctx.fillRect(0, 0, w, h);
    // a broad, slanted band of lighter navy behind the crest, like a broadcast graphic's panel
    ctx.fillStyle = "rgba(42,64,140,0.45)";
    ctx.beginPath();
    ctx.moveTo(w * 0.7, 0);
    ctx.lineTo(w, 0);
    ctx.lineTo(w, h);
    ctx.lineTo(w * 0.62, h);
    ctx.fill();
    ctx.strokeStyle = "rgba(220,184,101,0.5)";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(w * 0.7, 0);
    ctx.lineTo(w * 0.62, h);
    ctx.stroke();
    // the panel's own glow, brightest along the top
    const sheen = ctx.createLinearGradient(0, 0, 0, h);
    sheen.addColorStop(0, "rgba(190,205,255,0.08)");
    sheen.addColorStop(0.5, "rgba(190,205,255,0)");
    ctx.fillStyle = sheen;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(220,184,101,0.6)";
    ctx.lineWidth = 4;
    ctx.strokeRect(14, 14, w - 28, h - 28);
  }, undefined, SHARPNESS);
}

/** What the screen announces, on a clear background: revealed by the wipe in the shader. */
function useAnnouncement() {
  return useCanvasTexture(W, H, (ctx, w, h) => {
    const x = 64;
    // the lettering stays left of the crest
    const room = w * 0.69 - x;
    /** Sets the font, shrunk if need be so `line` fits in `width`. */
    const fit = (line: string, width: number, size: number, weight: number, spacing: number) => {
      for (; size > 24; size -= 2) {
        ctx.font = text(size, weight);
        ctx.letterSpacing = `${Math.round(size * spacing)}px`;
        if (ctx.measureText(line).width <= width) break;
      }
      return size;
    };
    ctx.textBaseline = "alphabetic";
    // the tag: navy capitals on a slanted gold tab
    const tag = "SIGNING WINDOW OPEN";
    fit(tag, room - 60, 44, 700, 0.12);
    const tw = ctx.measureText(tag).width;
    ctx.fillStyle = GOLD;
    ctx.beginPath();
    ctx.moveTo(x, 92);
    ctx.lineTo(x + 14, 38);
    ctx.lineTo(x + tw + 58, 38);
    ctx.lineTo(x + tw + 44, 92);
    ctx.fill();
    ctx.fillStyle = C.navyDeep;
    ctx.fillText(tag, x + 28, 81);
    // the name and number, as big as fits
    const surname = site.name.split(" ").pop()!.toUpperCase();
    const number = String(site.number);
    const size = fit(`${surname} ${number}`, room, 172, 700, 0.01);
    ctx.fillStyle = CREAM;
    ctx.fillText(surname, x - size * 0.03, 240);
    ctx.fillStyle = GOLD;
    ctx.fillText(number, x - size * 0.03 + ctx.measureText(`${surname} `).width, 240);
    // a gold rule under the name
    ctx.fillRect(x, 262, 280, 6);
    // the subject and the university
    const sub = `${site.studying.toUpperCase()} · NORTHEASTERN`;
    ctx.fillStyle = CREAM;
    fit(sub, room, 60, 500, 0.05);
    ctx.fillText(sub, x, 336);
    ctx.letterSpacing = "0px";
    drawCrestBadge(ctx, w * 0.845, h * 0.5, h * 0.6, { font: serif() });
  }, undefined, SHARPNESS);
}

/** A soft glow round the lit screen, on the roof and the stand behind it. */
function useHalo() {
  return useCanvasTexture(128, 64, (ctx, w, h) => {
    const g = ctx.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, w / 2);
    g.addColorStop(0, "rgba(120,140,210,1)");
    g.addColorStop(0.45, "rgba(80,100,180,0.45)");
    g.addColorStop(1, "rgba(60,80,160,0)");
    ctx.setTransform(1, 0, 0, h / w, 0, 0);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, w);
  }, undefined, 1);
}

/**
 * The screen's housing: a dark frame a little larger than the face, tucked
 * under the floodlights, its top edge catching their light. One draw.
 */
function useHousing() {
  return useMemo(() => {
    const part = (w: number, h: number, x: number, y: number, colour: string) => {
      const g = new PlaneGeometry(w, h);
      g.translate(x, y, 0);
      const c = new Color(colour);
      const n = g.attributes.position.count;
      const colours = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) colours.set([c.r, c.g, c.b], i * 3);
      g.setAttribute("color", new BufferAttribute(colours, 3));
      return g;
    };
    const { width: sw, height: sh } = SCREEN;
    const top = sh / 2 + 0.018;
    return mergeGeometries([
      part(sw + 0.036, sh + 0.036, 0, 0, "#090c17"),
      part(sw + 0.036, 0.009, 0, top - 0.0045, "#545d7a"),
    ]);
  }, []);
}

/**
 * The stadium's big screen, at the end of the tunnel. Dark glass until the
 * visitor walks down the tunnel to Contact, when it lights up like a transfer
 * announcement: the panel powers on, then the words wipe in from the left, the
 * top line a beat ahead of the next. Once, calmly: no flashing, no loop. With
 * reduced motion it's simply on.
 */
export function StadiumScreen({ z }: { z: number }) {
  const at = useIsAt("/contact");
  const backdrop = useBackdrop();
  const announcement = useAnnouncement();
  const halo = useHalo();
  const housing = useHousing();
  const state = useRef({ t: 0, power: 0, started: false });

  const faceMaterial = useMemo(() => {
    const uniforms = { uText: { value: announcement }, uT: { value: 0 }, uPower: { value: 0 } };
    const m = new MeshBasicMaterial({ map: backdrop, toneMapped: false });
    m.userData.reveal = uniforms;
    m.onBeforeCompile = (shader) => {
      Object.assign(shader.uniforms, uniforms);
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform sampler2D uText;\nuniform float uT;\nuniform float uPower;")
        .replace(
          "#include <map_fragment>",
          /* glsl */ `
          vec3 back = texture2D(map, vMapUv).rgb;
          vec4 words = texture2D(uText, vMapUv);
          // powers on over the first 0.6 s
          float power = smoothstep(0.0, 0.6, uT) * uPower;
          // a soft wipe from the left, slanted so each line starts a beat after the one above
          float along = vMapUv.x * 0.85 + (1.0 - vMapUv.y) * 0.3;
          float front = (uT - 0.4) * 1.0;
          float shown = 1.0 - smoothstep(front - 0.12, front, along);
          vec3 lit = mix(back, words.rgb, words.a * shown);
          // standing by: its navy panel and keyline glowing faintly (pure black read as a
          // dead screen from the room), a touch lighter towards the top under the floodlights
          vec3 glass = back * 0.2 + vec3(0.01, 0.012, 0.02) * vMapUv.y;
          diffuseColor.rgb = mix(glass, lit, power);
          `,
        );
    };
    m.customProgramCacheKey = () => "stadium-screen";
    return m;
  }, [backdrop, announcement]);
  const face = useRef<Mesh>(null);
  const haloMesh = useRef<Mesh>(null);
  const haloMaterial = useRef<MeshBasicMaterial>(null);

  useFrame(({ camera }, dt) => {
    const s = state.current;
    const reduced = prefersReducedMotion();
    const step = Math.min(dt, 0.25);
    if (at) {
      if (!s.started && (reduced || camera.position.z < LIGHT_AT)) s.started = true;
      if (s.started) {
        s.power = 1;
        s.t = reduced ? 10 : Math.min(s.t + step, 10);
      }
    } else {
      s.power = reduced ? 0 : Math.max(0, s.power - step / FADE_OUT);
      if (s.power === 0) {
        s.started = false;
        s.t = 0;
      }
    }
    const reveal = (face.current?.material as MeshBasicMaterial | undefined)?.userData.reveal;
    if (reveal) {
      reveal.uT.value = s.t;
      reveal.uPower.value = s.power;
    }
    const glow = s.power * Math.min(1, Math.max(0, (s.t - 0.2) / 0.8));
    if (haloMaterial.current) haloMaterial.current.opacity = glow * 0.5;
    if (haloMesh.current) haloMesh.current.visible = glow > 0.001;
  });

  return (
    <group position={[0, SCREEN.y, z]}>
      <mesh ref={haloMesh} position={[0, 0, 0.001]} visible={false}>
        <planeGeometry args={[SCREEN.width * 1.5, SCREEN.height * 2]} />
        <meshBasicMaterial
          ref={haloMaterial}
          map={halo}
          color="#6f86d6"
          transparent
          opacity={0}
          blending={AdditiveBlending}
          depthWrite={false}
          toneMapped={false}
        />
      </mesh>
      <mesh geometry={housing} position={[0, 0, 0.002]}>
        <meshBasicMaterial vertexColors toneMapped={false} />
      </mesh>
      <mesh ref={face} position={[0, 0, 0.003]} material={faceMaterial}>
        <planeGeometry args={[SCREEN.width, SCREEN.height]} />
      </mesh>
    </group>
  );
}
