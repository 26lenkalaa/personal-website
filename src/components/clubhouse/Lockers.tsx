"use client";

import { useFrame } from "@react-three/fiber";
import { useMemo, useRef, type Ref } from "react";
import { AdditiveBlending, CanvasTexture, Color, DoubleSide, MeshBasicMaterial, MeshPhysicalMaterial, MeshStandardMaterial, SRGBColorSpace, Vector2, type Group, type PointLight, type Texture } from "three";
import { LOOK } from "./looks";
import { site } from "@/content/site";
import { isSoftwareRenderer } from "@/lib/renderTier";
import { prefersReducedMotion, rng, useCanvasTexture, useEased, useGlowTexture, useIsAt } from "./helpers";
import { grained, lacquer, surfaceMaterial, useMetalEnvironment, useSurface, type Surface } from "./surfaces";

// The lockers' and bench's oak, as it looked before the photographic texture.
const OAK = "#8c6a4b";
import { Hotspot } from "./Hotspot";
import { Sign, nineSlice } from "./Sign";
import { ROOM } from "./Room";
import { Shirt, ShirtShadow, drawKitName, drawKitNumber } from "./Shirt";
import { Boot, COLOURWAYS, type BootStyle } from "./Boot";
import { Honour } from "./Honours";
import { crispOnCompile, preloadModel, useModel } from "./useModel";
import { Optional } from "./Optional";
import { Cap, ShelfHeadphones, ShelfShinPads } from "./LockerKit";
import { ContactShadows } from "./Wear";

const N = 5;
const LW = 0.92;
const LH = 2.2;
const LD = 0.5;
const GAP = 0.02;
const MINE = 2;
// light oak for the locker frames in the timber look (a modern club dressing room's joinery)
// honey oak, a touch less orange than raw timber
const TIMBER = "#c2a07a";
// Spurs legends either side of me, each in the number they made famous.
const MY_NAME = site.name.split(" ").slice(-1)[0];
const PLAYERS: { number: number; name: string }[] = [
  { number: 10, name: "Kane" },
  { number: 7, name: "Son" },
  { number: site.number, name: MY_NAME },
  { number: 11, name: "Bale" },
  { number: 26, name: "King" },
];
export const LOCKERS_X = 0;
export const lockerX = (i: number) => (i - (N - 1) / 2) * (LW + GAP);

// Nameplates fill most of the header (0.94 x 0.2 m) so they read from the
// home view: 4.5:1, with the modelled frame 9-sliced around them. Mine is a
// little bigger; the header's height is what caps it.
const PLATE_ASPECT = 4.3;
const plateSize = (mine: boolean): [number, number] => {
  const h = mine ? 0.205 : 0.2;
  return [h * PLATE_ASPECT, h];
};
// the face as modelled in locker.glb, whose frame's lip overlaps it by 6 mm
const MODEL_PLATE: [number, number] = [0.44, 0.11];

function Nameplate({ number, name, mine }: { number: number; name: string; mine: boolean }) {
  // Big, bold, navy on ivory: the number and the name share the plate, and
  // both keep clear of the frame's lip.
  const tex = useCanvasTexture(128 * PLATE_ASPECT, 128, (ctx, w, h) => {
    if (LOOK.lockers === "timber") {
      // a backlit club-navy panel with the number and name in white, left-aligned
      const g = ctx.createLinearGradient(0, 0, 0, h);
      g.addColorStop(0, "#2a4aa8");
      g.addColorStop(1, "#16296e");
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, w, h);
      if (mine) {
        // the captain's plate: a gold keyline and a gold number, so locker 19 reads as his from across the room
        ctx.strokeStyle = "#e2b867";
        ctx.lineWidth = 9;
        ctx.strokeRect(9, 9, w - 18, h - 18);
      }
      const family = getComputedStyle(document.documentElement).getPropertyValue("--font-barlow").trim() || "sans-serif";
      ctx.fillStyle = mine ? "#f1cf86" : "#ffffff";
      ctx.textBaseline = "middle";
      // 1.4x the old lettering, so it reads from the room view; the caps
      // (about 0.7 em) keep a ~20% margin top and bottom inside the plate
      const pad = 30;
      ctx.font = `700 106px ${family}`;
      ctx.fillText(String(number), pad, h / 2 + 5);
      const numW = ctx.measureText(String(number)).width;
      ctx.fillStyle = "#ffffff";
      ctx.font = `600 81px ${family}`;
      ctx.letterSpacing = "3px";
      ctx.fillText(name.toUpperCase(), pad + numW + 30, h / 2 + 5, w - numW - pad * 2 - 30);
      return;
    }
    ctx.fillStyle = "#eeebe3";
    ctx.fillRect(0, 0, w, h);
    // number and name centred together as one group, so short names don't leave a hole
    const nameStyle = { capHeight: 64, tracking: 0.06, stretch: "semi-condensed" as CanvasFontStretch, pinline: false };
    const numW = drawKitNumber(ctx, String(number), 0, 0, 90, 150, true);
    const nameW = drawKitName(ctx, name, 0, 0, w * 0.64, { ...nameStyle, measure: true });
    const gap = 34;
    const left = (w - (numW + gap + nameW)) / 2;
    drawKitNumber(ctx, String(number), left + numW / 2, h / 2, 90, 150);
    drawKitName(ctx, name, left + numW + gap + nameW / 2, h / 2, w * 0.64, nameStyle);
  });
  return (
    <mesh position={[0, LH - 0.1, LD / 2 + 0.022]}>
      <planeGeometry args={plateSize(mine)} />
      {LOOK.backlight ? (
        // backlit acrylic: the panel glows a soft warm white behind the lettering
        <meshBasicMaterial map={tex} color={new Color(0.9, 0.88, 0.84)} toneMapped={false} onBeforeCompile={crispOnCompile} />
      ) : (
      /* matte, so the spotlights don't lay a sheen over the lettering; my
         plate sits right under the brightest light, so it's a little dimmer */
      <meshStandardMaterial
        map={tex}
        roughness={0.85}
        envMapIntensity={0.5}
        color={mine ? "#c9ced8" : "#ffffff"}
        onBeforeCompile={crispOnCompile}
      />
      )}
    </mesh>
  );
}


// Every player's boots are different: colours, and how they were left.
// Each player's own boot (speed, control or classic leather) and colourway.
const BOOTS: BootStyle[] = [
  { ...COLOURWAYS.blackGold, kind: "control", pose: "neat" },
  { ...COLOURWAYS.voltSurge, kind: "speed", pose: "angled", mud: true },
  { ...COLOURWAYS.clubhouse, kind: "speed", pose: "neat" }, // mine
  // upright, both boots in view: knocked over, the pink pair read as slippers, and
  // kicked apart one black boot hid behind the bench leg
  { ...COLOURWAYS.pinkShock, kind: "speed", pose: "angled" },
  { ...COLOURWAYS.heritageBlack, kind: "classic", pose: "neat", mud: true },
];

// Kicked off at the foot of the bench rather than tucked far under it, where
// they sat in its shadow and read as dark specks from the room: out at its
// edge the overhead lights catch them and the bench's blue LED washes the
// carpet under them. They lie mostly side-on to the room, so it sees each
// boot's whole colourway rather than its toe, and they're full adult size
// (about 30 cm long).
const BOOT_SCALE = 1.07;
// boot centres, just behind the bench's front edge (locker z 0.77), so each
// pokes out from under it into the light and they all stay in the About
// close-up, whose bottom edge cuts the floor about 15 cm in front of the bench
const BOOT_LINE = 0.75;
// half the sole's width: how far a boot lying on its side rises off the floor
const BOOT_SIDE = 0.047 * BOOT_SCALE;
// [x, z, turn, roll] for the left and right boot, by how they were left.
// Turn 0 points the toe into the room, +PI/2 to the right; roll tips it onto its side.
const BOOT_POSES: Record<BootStyle["pose"], [number, number, number, number][]> = {
  // a pair set down together, one a little behind and past the other
  neat: [
    [-0.1, 0.035, 1.22, 0],
    [0.07, -0.04, 1.34, 0],
  ],
  // stepped out of: one swung round
  angled: [
    [-0.13, -0.02, 1.9, 0],
    [0.1, -0.02, 1.2, 0],
  ],
  // one knocked over on its side, its studs to the room
  tipped: [
    [-0.12, -0.02, -1.25, 0],
    [0.13, 0.02, -1.62, Math.PI / 2],
  ],
  // kicked off, toes every which way
  apart: [
    [-0.2, 0.01, 2.0, 0],
    [0.18, -0.02, -1.15, 0],
  ],
};

function Boots({ style, mirror = false }: { style: BootStyle; mirror?: boolean }) {
  // a pair left the same way as a teammate's is set down the other way round
  const pose = useMemo(
    () => BOOT_POSES[style.pose].map(([x, z, ry, roll]): [number, number, number, number] => (mirror ? [-x, z, -ry, -roll] : [x, z, ry, roll])),
    [style.pose, mirror],
  );
  // a soft shadow under each, a boot's footprint (or its side's, lying down)
  const shadows = useMemo(
    () => pose.map(([x, z, ry, roll]): [number, number, number, number, number] => [x, z, (roll ? 0.13 : 0.095) * BOOT_SCALE, 0.28 * BOOT_SCALE, ry]),
    [pose],
  );
  return (
    <group position={[0, 0, BOOT_LINE]}>
      {pose.map(([x, z, ry, roll], i) => (
        <group key={i} position={[x, roll ? BOOT_SIDE : 0, z]} rotation={[0, ry, roll]} scale={BOOT_SCALE}>
          <Boot style={style} />
        </group>
      ))}
      <ContactShadows spots={shadows} opacity={0.6} />
    </group>
  );
}

/**
 * A slim navy club hanger with a chrome swivel hook, modelled in Blender
 * (blender/agent-jerseys/hanger.py); each shirt was cloth-simulated on it.
 */
// How far each hanger has swivelled on its hook (radians), so the row isn't five
// copies. Only a turn: a shirt on a hook hangs plumb, so none of them leans.
const HANG_TURN = [0.05, -0.07, 0, 0.08, -0.04];
// Where each hanger's hook rests on the rail (y 1.80, in line with the shirts),
// and how far below it the hanger's shoulders (the shirt's hanging point) are.
const HOOK: [number, number, number] = [0, 1.8, -LD / 2 + 0.14];
const HANGER_DROP = 0.42;

function Hanger() {
  const metal = useMetalEnvironment();
  // the hook's chrome reflects a lit room (see useMetalEnvironment), not the room's black open front
  const object = useModel(
    "hanger.glb",
    (_, mat) => {
      if (mat.name === "Chrome") mat.envMap = metal;
    },
    { merge: true },
  );
  return <primitive object={object} />;
}
preloadModel("hanger.glb");

/** What sits on each player's top shelf: just one thing, as before. */
function ShelfItem({ index }: { index: number }) {
  switch (index) {
    case 1:
      return <ShelfHeadphones />;
    case 3:
      return <Cap />;
    case 4:
      return <ShelfShinPads />;
    default:
      return null;
  }
}

/**
 * A shirt on its hanger, hung by hand from the rail and swivelled a touch on
 * its hook, back out, with its shadow on the slats. `shirt` and `shadow` are
 * the groups pivoting on the hook, for a shirt that moves (mine, on About).
 */
function HungShirt({ index, shirt, shadow }: { index: number; shirt?: Ref<Group>; shadow?: Ref<Group> }) {
  const { number, name } = PLAYERS[index];
  return (
    <>
      <group ref={shirt} position={HOOK} rotation={[0, HANG_TURN[index], 0]}>
        <group position={[0, -HANGER_DROP, 0]}>
          <Optional>
            <Hanger />
          </Optional>
          {/* mine is drawn finer (2x, the default for a named shirt): it's the one in the About close-up */}
          <Shirt number={number} name={name} sharpness={index === MINE ? undefined : 1.5} />
        </group>
      </group>
      {/* its shadow on the slats (outside the turn: it lies flat on the panel) */}
      <group ref={shadow} position={HOOK}>
        <group position={[0, -HANGER_DROP, 0]}>
          <ShirtShadow number={number} turn={HANG_TURN[index]} x={lockerX(index)} />
        </group>
      </group>
    </>
  );
}

// The swing when About opens: it starts as the camera arrives (most of the way
// there after this long, s), the shirt swaying side to side from its hook at a
// 60-70 cm pendulum's pace and the hanger swivelling a little (amplitudes in
// radians: the hem moves 4 cm at most, well clear of the dividers; periods
// in s), and dies away over a few seconds.
const NUDGE_AT = 0.8;
const NUDGE = { sway: 0.045, swayPeriod: 1.55, turn: 0.08, turnPeriod: 2.3, fade: 2.2, length: 10 };
// my bay's own warm key light, which comes up by about a third on About
const BAY_KEY = 0.75;

/**
 * My shirt hangs like the others: same size, same hanger and rail, back out.
 * About acknowledges it rather than lifting it out (a close-up of it turned
 * round and enlarged looked oversized and stiff, over the dividers): its bay's
 * warm light comes up a touch and, as the camera arrives, it swings gently on
 * its hook, as if just brushed, and settles. Its shadow on the slats swings
 * with it. No swing with reduced motion, or without a GPU, where a frame can
 * take a second and a swing would only read as a jitter.
 */
function MyShirt() {
  const at = useIsAt("/about");
  const warm = useEased(at, 2.6);
  const shirt = useRef<Group>(null);
  const shadow = useRef<Group>(null);
  const light = useRef<PointLight>(null);
  const was = useRef(false);
  // seconds since the swing began (negative: waiting for the camera), null when at rest
  const since = useRef<number | null>(null);

  useFrame((_, dt) => {
    // a new swing on arriving, unless the last one is still going
    if (at && !was.current && since.current === null && !prefersReducedMotion() && !isSoftwareRenderer()) since.current = -NUDGE_AT;
    was.current = at;
    let sway = 0;
    let turn = 0;
    if (since.current !== null) {
      const s = (since.current += Math.min(dt, 0.1));
      if (s > NUDGE.length || prefersReducedMotion()) since.current = null;
      else if (s > 0) {
        // from rest, with a push: each starts at its fastest and dies away
        const fade = Math.exp(-s / NUDGE.fade);
        sway = NUDGE.sway * fade * Math.sin((s * 2 * Math.PI) / NUDGE.swayPeriod);
        turn = NUDGE.turn * fade * Math.sin((s * 2 * Math.PI) / NUDGE.turnPeriod);
      }
    }
    shirt.current?.rotation.set(0, HANG_TURN[MINE] + turn, sway);
    // The shadow on the slats sways with it from the hook, and narrows as it turns.
    if (shadow.current) {
      shadow.current.rotation.z = sway;
      shadow.current.scale.x = Math.cos(turn);
    }
    if (light.current) light.current.intensity = BAY_KEY * (1 + 0.35 * warm.current);
  });

  return (
    <>
      <HungShirt index={MINE} shirt={shirt} shadow={shadow} />
      {/* low and in front, so it lights the shirt without blowing out the nameplate; */}
      {/* his bay alone gets a warm key, like a player's spot in a club's matchday dressing */}
      <pointLight ref={light} position={[0, 1.55, 0.5]} intensity={BAY_KEY} distance={2.2} decay={1.6} color="#ffd9a6" />
    </>
  );
}

/** A soft cone of light falling from the top of a cubicle. */
let washTexture: CanvasTexture | null = null;
/** Light from a strip at the top, falling off down the slats and towards the sides. */
function getWashTexture() {
  if (!washTexture) {
    const c = document.createElement("canvas");
    c.width = 64;
    c.height = 256;
    const ctx = c.getContext("2d")!;
    const v = ctx.createLinearGradient(0, 0, 0, 256);
    for (let i = 0; i <= 8; i++) v.addColorStop(i / 8, `rgba(255,255,255,${(1 - i / 8) ** 1.8})`);
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, 64, 256);
    // fade the sides
    ctx.globalCompositeOperation = "destination-in";
    const hz = ctx.createLinearGradient(0, 0, 64, 0);
    hz.addColorStop(0, "rgba(0,0,0,0.25)");
    hz.addColorStop(0.3, "rgba(0,0,0,1)");
    hz.addColorStop(0.7, "rgba(0,0,0,1)");
    hz.addColorStop(1, "rgba(0,0,0,0.25)");
    ctx.fillStyle = hz;
    ctx.fillRect(0, 0, 64, 256);
    washTexture = new CanvasTexture(c);
    washTexture.colorSpace = SRGBColorSpace;
  }
  return washTexture;
}

/** A warm LED strip under the shelf, lighting the shirt and the slats from above. */
function Backlight({ strength = 1 }: { strength?: number }) {
  return (
    <>
      <mesh position={[0, 1.843, 0.19]}>
        <boxGeometry args={[LW - 0.1, 0.006, 0.014]} />
        <meshBasicMaterial color={new Color(1.25, 1.05, 0.78)} toneMapped={false} />
      </mesh>
      <mesh position={[0, 1.84 - 0.55, -LD / 2 + 0.035]}>
        <planeGeometry args={[LW - 0.06, 1.1]} />
        <meshBasicMaterial map={getWashTexture()} color="#ffc98a" transparent opacity={0.3 * strength} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
      {/* the strip's light on the shirt itself */}
      <mesh position={[0, 1.84 - 0.42, -0.105]}>
        <planeGeometry args={[0.62, 0.84]} />
        <meshBasicMaterial map={getWashTexture()} color="#ffd6a0" transparent opacity={0.1 * strength} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
    </>
  );
}

function LightCone({ strength = 1 }: { strength?: number }) {
  const glow = useGlowTexture();
  return (
    <mesh position={[0, LH - 0.95, 0.02]}>
      {/* narrow enough to stay inside the cubicle: wider cones poked through the wall */}
      <coneGeometry args={[0.22, 1.5, 32, 1, true]} />
      <meshBasicMaterial
        map={glow}
        color="#dfe8ff"
        transparent
        opacity={0.03 * strength}
        blending={AdditiveBlending}
        depthWrite={false}
        side={DoubleSide}
      />
    </mesh>
  );
}

/**
 * The back of a cubicle: vertical oak slats, with the shading a recessed box
 * gets baked in (darker under the header, at the sides and behind the seat).
 * That soft occlusion is most of what makes it read as a real cubicle. The
 * slats are cut from the photographed oak, each from its own part of the
 * board so no two match, at about the photo's own resolution (2x), so the
 * grain holds up in the About close-up instead of a few drawn streaks.
 */
function useCubicleBack(oak: Surface) {
  const photo = oak.map?.image as CanvasImageSource | undefined;
  const drawable = typeof HTMLImageElement !== "undefined" && (photo instanceof HTMLImageElement || photo instanceof HTMLCanvasElement || (typeof ImageBitmap !== "undefined" && photo instanceof ImageBitmap));
  return useCanvasTexture(
    320,
    760,
    (ctx, w, h) => {
      const r = rng(23);
      const slats = 6;
      ctx.fillStyle = "#8c6a4b";
      ctx.fillRect(0, 0, w, h);
      if (drawable && photo) {
        // a metre of grain to a photo (about 350 units here), turned so it runs up the slats
        const size = 350;
        for (let i = 0; i < slats; i++) {
          const x0 = (i * w) / slats;
          ctx.save();
          ctx.beginPath();
          ctx.rect(x0, 0, w / slats, h);
          ctx.clip();
          ctx.translate(x0 + w / slats / 2, 0);
          ctx.rotate(Math.PI / 2);
          // each slat from a different part of the photo
          const along = -r() * size;
          const across = -size / 2 + (r() - 0.5) * 200;
          for (let y = along; y < h; y += size) ctx.drawImage(photo, y, across, size, size);
          ctx.restore();
        }
        // the photo's honey oak deepened to the slats' darker tone, each slat a shade apart
        ctx.globalCompositeOperation = "multiply";
        for (let i = 0; i < slats; i++) {
          const k = 214 + Math.round((r() - 0.5) * 18);
          ctx.fillStyle = `rgb(${k},${k - 10},${k - 18})`;
          ctx.fillRect((i * w) / slats, 0, w / slats, h);
        }
        ctx.globalCompositeOperation = "source-over";
      } else {
        // fine vertical grain
        for (let i = 0; i < 260; i++) {
          const x = r() * w;
          ctx.fillStyle = r() < 0.6 ? `rgba(40,22,10,${0.03 + r() * 0.05})` : `rgba(255,232,205,${0.02 + r() * 0.03})`;
          ctx.fillRect(x, 0, 0.6 + r() * 1.4, h);
        }
      }
      // slat grooves, each with a lit edge
      for (let i = 1; i < slats; i++) {
        const x = (i * w) / slats;
        ctx.fillStyle = "rgba(25,14,6,0.55)";
        ctx.fillRect(x - 1.5, 0, 3, h);
        ctx.fillStyle = "rgba(255,235,210,0.12)";
        ctx.fillRect(x + 1.5, 0, 1.2, h);
      }
      const shade = (x0: number, y0: number, x1: number, y1: number, a: number) => {
        const g = ctx.createLinearGradient(x0, y0, x1, y1);
        g.addColorStop(0, `rgba(6,8,20,${a})`);
        g.addColorStop(1, "rgba(6,8,20,0)");
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, w, h);
      };
      shade(0, 0, 0, h * 0.2, 0.6); // under the header
      shade(0, 0, w * 0.16, 0, 0.42); // left side wall
      shade(w, 0, w * 0.84, 0, 0.42); // right side wall
      shade(0, h, 0, h * 0.72, 0.35); // behind and below the seat
    },
    undefined,
    2,
  );
}

/**
 * Rich navy leather for the seats: the vinyl grain as colour, and the leather
 * scan's own relief as a normal map (stored 8x exaggerated, so it survives
 * compression; scaled back here to a little over life), which breaks the
 * downlights' highlights up over the grain the way real hide does instead of
 * a smooth plastic glint. A thin satin coat catches the lights on the
 * tufting's crowns, and a faint sheen rims it at grazing angles, as worn hide has.
 */
function leather(mat: MeshStandardMaterial, vinyl: Surface) {
  const g = grained(mat, vinyl);
  return new MeshPhysicalMaterial({
    map: g.map,
    color: g.color,
    roughness: 0.5,
    // (not without a GPU: there the seats draw plainer, and the relief would only cost time)
    normalMap: isSoftwareRenderer() ? null : (vinyl.normalMap ?? null),
    // y flipped: the model's UVs are glTF's, as GLTFLoader does for its own normal maps
    normalScale: new Vector2(0.3, -0.3),
    clearcoat: 0.16,
    clearcoatRoughness: 0.38,
    sheen: 0.3,
    sheenRoughness: 0.55,
    sheenColor: "#7b8fd6",
  });
}

function LockerModel({ index, oak, timber, vinyl, back, mine }: { index: number; oak: Surface; timber: Surface; vinyl: Surface; back: Texture; mine: boolean }) {
  const metal = useMetalEnvironment();
  const object = useModel("locker.glb", (mesh, mat) => {
    mesh.receiveShadow = true;
    // the rail, hooks and brackets: polished chrome reflecting a lit room (see
    // useMetalEnvironment); with the room's own reflections they mirrored its
    // black open front and read as dark grey rods
    if (mat.name === "Chrome") mat.envMap = metal;
    // the rail sits in line with the shirts, so the hanger hooks rest on it
    if (mesh.name === "Rail" || mesh.name === "RailBrackets") mesh.position.z -= 0.05;
    if (mat.name === "Back") {
      const tex = back.clone();
      tex.flipY = false; // glTF UVs
      tex.needsUpdate = true;
      return new MeshStandardMaterial({ map: tex, roughness: 0.6 });
    }
    if (mat.name === "Oak") return surfaceMaterial(oak, { color: OAK, roughness: 0.5, varnish: 0.45 });
    if (mat.name === "Navy" && mat instanceof MeshStandardMaterial) return LOOK.lockers === "timber" ? surfaceMaterial(timber, { color: TIMBER, roughness: 0.5, varnish: 0.3 }) : lacquer(mat);
    if (mat.name === "Cushion" && mat instanceof MeshStandardMaterial) return leather(mat, vinyl);
    if (mat.name === "Piping" && mat instanceof MeshStandardMaterial) return grained(mat, vinyl);
    if (mat.name === "Downlight") {
      mesh.castShadow = false;
      return new MeshBasicMaterial({ color: mine ? new Color(1.1, 1.1, 1.15) : new Color(1, 1, 1.05), toneMapped: false });
    }
    // the frame grows with the plate, keeping its modelled rim
    if (mesh.name === "NameplateFrame") {
      const [w, h] = plateSize(mine);
      mesh.geometry = nineSlice(mesh.geometry, (w - MODEL_PLATE[0]) / 2, (h - MODEL_PLATE[1]) / 2);
    }
  }, { merge: true, light: `locker-${index}` });
  return <primitive object={object} />;
}
preloadModel("locker.glb");

/**
 * The oak for the cubicle frames, headers and end panels. Their UVs are laid
 * out at about 4.8 m to the unit, so the photo once stretched a metre of grain
 * over nearly five (soft, blocky streaks up close) and ran it front to back
 * across the uprights. Repeated five times it comes out at about a metre per
 * photo, as sharp as the texture allows, and turned a quarter so the grain runs
 * up the uprights and along the headers, as a joiner would cut it.
 */
function useTimber() {
  return useSurface("oak", [5, 5], 0.7, true);
}

function LockerEnds() {
  const timber = useTimber();
  return (
    <primitive
      object={useModel(
        "locker-ends.glb",
        (_, mat) => (mat.name === "Navy" && mat instanceof MeshStandardMaterial ? (LOOK.lockers === "timber" ? surfaceMaterial(timber, { color: TIMBER, roughness: 0.5, varnish: 0.3 }) : lacquer(mat)) : undefined),
        { merge: true, light: "locker-ends" },
      )}
    />
  );
}
preloadModel("locker-ends.glb");

function Locker({ index, oak, timber, vinyl, back }: { index: number; oak: Surface; timber: Surface; vinyl: Surface; back: Texture }) {
  const mine = index === MINE;
  return (
    <group position={[lockerX(index), 0, 0]}>
      {/* the cubicle: frame, header, slatted back, shelf, rail, quilted seat; modelled in Blender */}
      <Optional>
        <LockerModel index={index} oak={oak} timber={timber} vinyl={vinyl} back={back} mine={mine} />
      </Optional>
      <ShelfItem index={index} />
      {LOOK.backlight ? <Backlight strength={mine ? 1.3 : 1} /> : <LightCone strength={mine ? 1.8 : 1} />}
      <Nameplate number={PLAYERS[index].number} name={PLAYERS[index].name} mine={mine} />

      {mine ? (
        <MyShirt />
      ) : (
        <>
          <HungShirt index={index} />
          {/* each legend's best-known honour on their seat */}
          <Honour player={PLAYERS[index].name} />
        </>
      )}
      <Boots style={BOOTS[index]} mirror={mine} />
    </group>
  );
}

function BenchModel({ oak, vinyl }: { oak: Surface; vinyl: Surface }) {
  const metal = useMetalEnvironment();
  const object = useModel("bench.glb", (mesh, mat) => {
    mesh.receiveShadow = true;
    // the brushed steel legs pick up the lit room, not the dark front (see useMetalEnvironment)
    if (mat.name === "Steel") {
      mat.envMap = metal;
      mat.envMapIntensity = 1.4;
    }
    if (mat.name === "Oak") return surfaceMaterial(oak, { color: OAK, roughness: 0.5, varnish: 0.45 });
    if (mat.name === "Leather" && mat instanceof MeshStandardMaterial) return leather(mat, vinyl);
    // the strip glows, unlit, as before
    if (mat.name === "LED") return new MeshBasicMaterial({ color: new Color(0.6, 0.72, 1.0), toneMapped: false });
  }, { merge: true, light: "bench" });
  return <primitive object={object} />;
}
preloadModel("bench.glb");

/**
 * What a squad leaves behind, kept to a few things: a folded towel and a
 * water bottle on the bench and a kit bag by it (modelled in Blender, clutter.glb).
 * Each prop is placed by hand, a little off square, so it reads as lived in.
 */
// locker, x and z offset (m), turn: not one per seat on a grid
const BOTTLES: [number, number, number, number][] = [
  [0, 0.36, -0.12, 0.4],
  [1, -0.28, -0.05, 1.9],
  [3, 0.22, -0.15, 2.6],
  [3, 0.34, -0.06, 0.9],
  [4, -0.31, -0.09, 3.7],
];

function Clutter() {
  const object = useModel("clutter.glb", (_, mat) => {
    // The bottles and towel sit on the bench right under the lockers' spotlight,
    // where their near-white plastic and cotton came out far brighter than the
    // tone mapping shows: flat cream cut-outs with no roundness. Whites this
    // much darker still read as white there, and keep their shading and folds.
    if (mat.name === "BottleBody") mat.color.setRGB(0.36, 0.36, 0.35);
    if (mat.name === "TowelWhite") mat.color.setRGB(0.4, 0.385, 0.35);
  });
  const parts = useMemo(() => {
    const get = (name: string) => object.getObjectByName(name)!;
    // the bench top's front edge (bench-local y 0.52, z 0.22) meets the draped
    // towel's fold line (model y 0.2433, z 0.0766)
    const bench = LD / 2 + 0.3;
    const place: [string, [number, number, number], [number, number, number]][] = [
      ["TowelFolded", [1.42, 0.521, bench - 0.02], [0, -0.32, 0]],
      // a water bottle at most places, each put down where its player left it
      ...BOTTLES.map(([i, dx, dz, ry]): [string, [number, number, number], [number, number, number]] => ["Bottle", [lockerX(i) + dx, 0.521, bench + dz], [0, ry, 0]]),
    ];
    return place.map(([name, position, rotation], i) => {
      const o = get(name).clone();
      o.position.set(...position);
      o.rotation.set(...rotation);
      o.name = `${name}-${i}`;
      return o;
    });
  }, [object]);
  return (
    <>
      {parts.map((o) => (
        <primitive key={o.name} object={o} />
      ))}
    </>
  );
}
preloadModel("clutter.glb");

function Bench({ oak, vinyl }: { oak: Surface; vinyl: Surface }) {
  const width = N * (LW + GAP);
  const glow = useGlowTexture();
  return (
    <group position={[0, 0, LD / 2 + 0.3]}>
      {/* upholstered top, oak shelf, steel legs and LED strip: modelled in Blender */}
      <Optional>
        <BenchModel oak={oak} vinyl={vinyl} />
      </Optional>
      {/* the LED's glow on the floor */}
      <mesh position={[0, 0.006, 0.45]} rotation-x={-Math.PI / 2}>
        <planeGeometry args={[width, 0.9]} />
        <meshBasicMaterial map={glow} color="#7fa8ff" transparent opacity={0.14} blending={AdditiveBlending} depthWrite={false} />
      </mesh>
    </group>
  );
}

export function Lockers() {
  // photographic oak (see surfaces.ts)
  const oak = useSurface("oak", [1, 2.4], 0.7);
  const timber = useTimber();
  // vinyl grain on the upholstery, a few centimetres per repeat over each model's layout
  const vinyl = useSurface("vinyl", [22, 22]);
  const back = useCubicleBack(timber);
  return (
    <Hotspot
      href="/about"
      label="my locker"
     
      position={[LOCKERS_X, 0, ROOM.BACK + LD / 2 + 0.06]}
      labelPosition={[lockerX(MINE), LH + 0.35, 0.4]}
    >
      {Array.from({ length: N }, (_, i) => (
        <Locker key={i} index={i} oak={oak} timber={timber} vinyl={vinyl} back={back} />
      ))}
      <Bench oak={oak} vinyl={vinyl} />
      <Optional>
        <Clutter />
      </Optional>
      <Optional>
        <LockerEnds />
      </Optional>
      <Sign text="ABOUT ME" width={1.26} height={0.24} primary position={[lockerX(MINE), LH + 0.2, LD / 2 - 0.02]} />
    </Hotspot>
  );
}
