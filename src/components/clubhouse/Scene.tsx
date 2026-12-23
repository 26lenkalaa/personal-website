"use client";

import { markRoomReady, resetRoomReady } from "@/lib/roomReady";
import { isSoftwareRenderer } from "@/lib/renderTier";
import { usePath } from "@/lib/usePath";
import { Lightformer, PerformanceMonitor } from "@react-three/drei";
import { RoomEnvironment } from "./RoomEnvironment";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { BrightnessContrast, DepthOfField, EffectComposer, HueSaturation, SMAA, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode, type DepthOfFieldEffect } from "postprocessing";
import { useRouter } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { type Camera, MeshLambertMaterial, type MeshStandardMaterial, PMREMGenerator, Vector3, type Material, type Mesh, type Object3D, type SpotLight, type Texture, type WebGLRenderer, WebGLRenderTarget } from "three";
import { homeView, stationIndex } from "@/content/stations";
import { LOOK } from "./looks";
import { PrintEffect } from "./PrintEffect";
import { WarmthEffect } from "./WarmthEffect";
import { Ball } from "./Ball";
import { BootRoom } from "./BootRoom";
import { CameraRig, ignoreClick } from "./CameraRig";
import { Lockers } from "./Lockers";
import { Personal } from "./Personal";
import { Props } from "./Props";
import { Room } from "./Room";
import { Wear } from "./Wear";
import { TrophyCabinet } from "./TrophyCabinet";
import { Tunnel } from "./Tunnel";
import { Whiteboard } from "./Whiteboard";
import { arrivals, whenLoaded } from "./loaders";
import { isSoftMetal, softMetal } from "./softwareLook";
import { type SurfaceName, useSurface } from "./surfaces";

/**
 * Without a graphics card the browser draws everything on the CPU, the page
 * as well as the room, and the two take turns. The loading ball's bounce
 * asked for sixty page frames a second, and while the room was being set up
 * and drawn for the first time those took most of the turns: its first frame
 * took about 5 s instead of half a second (measured with a 4x slower CPU),
 * and far longer on a slow machine. So until the room has drawn, the page is
 * marked `data-room-warmup` and the ball rests (see BallLoader). From the
 * moment this code runs, since building the room's objects already draws.
 */
function holdLoader(on: boolean) {
  if (on) document.documentElement.dataset.roomWarmup = "";
  else delete document.documentElement.dataset.roomWarmup;
}
if (typeof window !== "undefined" && isSoftwareRenderer()) holdLoader(true);

/** A spotlight aimed at a point in the room. */
function Spot({
  position,
  target,
  ...props
}: {
  position: [number, number, number];
  target: [number, number, number];
  intensity: number;
  angle: number;
  color: string;
  castShadow?: boolean;
}) {
  const ref = useRef<SpotLight>(null);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    const light = ref.current;
    if (!light) return;
    light.target.position.set(...target);
    scene.add(light.target);
    return () => {
      scene.remove(light.target);
    };
  }, [scene, target]);
  return (
    <spotLight
      ref={ref}
      position={position}
      penumbra={0.85}
      decay={1.4}
      shadow-mapSize={[1024, 1024]}
      shadow-bias={-0.0003}
      // soft-edged shadows, like the diffuse light of a real room (PCF taps spread over a few texels)
      shadow-radius={6}
      {...props}
    />
  );
}

const LOCKER_TARGET: [number, number, number] = [0, 1.2, -4.6];
const CABINET_TARGET: [number, number, number] = [3.75, 1.2, -4.6];
const FLOOR_TARGET: [number, number, number] = [0, 0, 0.5];
const SHELF_TARGET: [number, number, number] = [-4.3, 1.2, -2.2];
const BOARD_TARGET: [number, number, number] = [4.35, 1.2, -1.3];

// The room is drawn into the effects chain's buffer, not straight onto the
// page, and three builds each shader differently for the two (no tone mapping
// or sRGB output inside the chain). Compiled for the page, as it was, every
// shader was built a second time, synchronously, on the first frame (53 of
// them, about a quarter of a second on a GPU and far longer without one).
let compileTarget: WebGLRenderTarget | undefined;
function compileForEffects(gl: WebGLRenderer, scene: Object3D, camera: Camera) {
  compileTarget ??= new WebGLRenderTarget(1, 1);
  const previous = gl.getRenderTarget();
  gl.setRenderTarget(compileTarget);
  // compileAsync builds every program before it first waits, so the target can be put back at once
  const done = gl.compileAsync(scene, camera).then(
    () => undefined,
    () => undefined,
  );
  gl.setRenderTarget(previous);
  return done;
}

/**
 * Once everything the room shows has loaded and is in the scene (whenLoaded:
 * the models too, which each load on their own, see Optional), compiles every
 * shader in the background (where the browser supports it) before the first
 * frame, so the page doesn't freeze while they build and nothing pops in
 * after the loader has gone.
 */
function Warmup({ onReady, software }: { onReady: () => void; software: boolean }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  const camera = useThree((s) => s.camera);
  useEffect(() => {
    let alive = true;
    // On a GPU, shaders are built for whatever has arrived while the rest
    // still downloads (checked every 300 ms, when something new is in), so
    // little is left once it all has: compiling, then reading each finished
    // program's settings back from the GPU, the slowest part of the first
    // frame. (Not without a GPU, where materials are swapped for plainer ones first.)
    let busy = false;
    let seen = -1;
    const prepare = () => {
      if (busy) return Promise.resolve();
      busy = true;
      seen = arrivals();
      return compileForEffects(gl, scene, camera).then(() => {
        for (const program of gl.info.programs ?? []) program.getUniforms();
        busy = false;
      });
    };
    const early = software ? undefined : setInterval(() => arrivals() !== seen && prepare(), 300);
    whenLoaded()
      .then(() => {
        clearInterval(early);
        if (!alive) return;
        // without a GPU, plain materials before compiling, or every shader is built twice
        if (software) plainMaterials(scene);
        return software ? compileForEffects(gl, scene, camera) : prepare();
      })
      .then(() => alive && onReady());
    return () => {
      alive = false;
      clearInterval(early);
    };
  }, [gl, scene, camera, onReady, software]);
  return null;
}

/**
 * Tells the page the room is up once its first frame has been drawn (after
 * the effects chain, which draws at priority 1) and the browser has had a
 * frame to show it. Counting animation frames from when drawing was allowed
 * could finish before the room's own first frame, so the loader sometimes
 * lifted off a canvas that hadn't drawn yet.
 */
function Reveal({ onDrawn }: { onDrawn: () => void }) {
  const done = useRef(false);
  useFrame(() => {
    if (done.current) return;
    done.current = true;
    requestAnimationFrame(onDrawn);
  }, 2);
  return null;
}

/**
 * Asks for one surface's maps (see surfaces.ts) as soon as the scene renders.
 * The components that use them ask one after another (Room wants its light
 * maps, then the carpet), so the carpet used to start downloading only once
 * the light maps had arrived; each surface in its own boundary here, they
 * all start at once, and the components find them loaded.
 */
function Prefetch({ surface }: { surface: SurfaceName }) {
  useSurface(surface);
  return null;
}
const SURFACES: SurfaceName[] = ["carpet", "plaster", "oak", "walnut", "vinyl"];

// Where the room's reflections are captured from: the middle of the room, at eye height.
const PROBE = new Vector3(0, 1.6, 1.5);

/**
 * Reflections of this room. Once the room has drawn, it's rendered into a cube
 * map from the middle of the room and used as the environment, so chrome,
 * gold, glass and varnish reflect the real strip lights, walls and lockers
 * instead of a generic studio. One capture, so it costs nothing per frame.
 */
function RoomReflections({ active, onCaptured }: { active: boolean; onCaptured: (captured: boolean) => void }) {
  const gl = useThree((s) => s.gl);
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    if (!active) return;
    let target: WebGLRenderTarget | undefined;
    let previous: Texture | null = null;
    // a moment after the first frames, so every texture has been uploaded
    const timer = setTimeout(() => {
      const pmrem = new PMREMGenerator(gl);
      previous = scene.environment;
      target = pmrem.fromScene(scene, 0.02, 0.3, 30, { size: 256, position: PROBE });
      pmrem.dispose();
      scene.environment = target.texture;
      // At full strength it's the room's own bounced light on every prop, so
      // the artificial fill lights below are turned down to match (measured:
      // the lockers come out as bright as before).
      scene.environmentIntensity = 1;
      onCaptured(true);
    }, 1200);
    return () => {
      clearTimeout(timer);
      if (target) {
        if (scene.environment === target.texture) scene.environment = previous;
        target.dispose();
        onCaptured(false);
      }
    };
  }, [active, gl, scene, onCaptured]);
  return null;
}

/**
 * Shadows are re-rendered only for a few seconds after the page changes (when
 * the shirt, trophies, notebook or board are moving), not every frame.
 */
function ShadowManager() {
  const pathname = usePath();
  // Frame time until which shadows keep refreshing; reset whenever the page changes.
  const until = useRef({ t: 0, path: "" });
  useFrame(({ gl }) => {
    const u = until.current;
    if (u.path !== pathname) {
      u.path = pathname;
      u.t = performance.now() + 3500;
    }
    gl.shadowMap.autoUpdate = false;
    if (performance.now() < u.t) gl.shadowMap.needsUpdate = true;
  });
  return null;
}

function Lights({ bounce }: { bounce: boolean }) {
  return (
    <>
      {/* A little cool fill so corners fall off into shade; the spots do the
          work, and the room's own reflections (RoomReflections) add the bounce.
          (A strong even fill is what made the room look flat.) Until the
          reflections are captured, and in software rendering, the fill stays
          at its old strength and the generated environment below stands in. */}
      <ambientLight intensity={(bounce ? 0.06 : 0.18) * LOOK.fill} color="#c3ccec" />
      <hemisphereLight args={["#f1f2f6", "#0d1019", (bounce ? 0.25 : 0.6) * LOOK.fill]} />
      {/* main overhead light, the only one that casts shadows */}
      <Spot position={[0, 3.3, 1.2]} target={FLOOR_TARGET} angle={1.1} intensity={34 * LOOK.spots} color={LOOK.key} castShadow />
      {/* warm pools on the lockers and the cabinet */}
      <Spot position={[0, 3.3, -1.2]} target={LOCKER_TARGET} angle={0.75} intensity={30 * LOOK.spots} color={LOOK.warm} />
      <Spot position={[3.75, 3.3, -1.8]} target={CABINET_TARGET} angle={0.5} intensity={17 * LOOK.spots} color={LOOK.warm} />
      {/* soft pools on the boot room and the tactics board, so they aren't left in the dark */}
      <Spot position={[-3.2, 3.3, -0.6]} target={SHELF_TARGET} angle={0.7} intensity={10 * LOOK.spots} color={LOOK.warm} />
      <Spot position={[3.2, 3.3, 0.4]} target={BOARD_TARGET} angle={0.7} intensity={10 * LOOK.spots} color={LOOK.key} />
      {/* cool fill along the side walls */}
    </>
  );
}

// How far each station's subject sits from its camera (About, Projects, Resume,
// Blog, Contact), for the close-ups' depth of field.
// (About sits 0.5 m further back for the motto; Contact walks down the tunnel to 2.2 m from the stadium screen)
const FOCUS = [4.7, 4.3, 3.1, 3.3, 2.2];

/**
 * Pulls focus like a camera operator: in a close-up the station's subject is
 * sharp and what's nearer or farther softens a little; in the room overview
 * nothing blurs. Eases in once the camera has arrived, so moves stay crisp.
 */
/** Eases the lens's blur towards `bokeh` and sets where it focuses. */
function pullFocus(dof: DepthOfFieldEffect, bokeh: number, ease: number, distance: number | null) {
  dof.bokehScale += (bokeh - dof.bokehScale) * ease;
  if (distance !== null) dof.cocMaterial.focusDistance = distance;
}

function FocusPuller({ effect, station }: { effect: React.RefObject<DepthOfFieldEffect | null>; station: number }) {
  const since = useRef(0);
  useEffect(() => {
    since.current = 0;
  }, [station]);
  useFrame((_, delta) => {
    const dof = effect.current;
    if (!dof) return;
    since.current += delta;
    // wait for the camera move (about a second) before blurring
    // a gentle lens: enough to separate the subject, never smeared
    const want = station >= 0 && since.current > 0.9 ? 1.2 : 0;
    pullFocus(dof, want, Math.min(1, delta * (want ? 2.5 : 8)), station >= 0 ? FOCUS[station] : null);
  });
  return null;
}

/**
 * Without a GPU every pixel of every frame is shaded on the CPU, and the
 * physically based extras (clearcoat on the lacquered walls and timber, sheen
 * on the shirts and seats) roughly double a surface's cost. In software
 * rendering, swap each MeshPhysicalMaterial for the plain standard material
 * with the same colours and maps: the room keeps its look, minus the varnish
 * glints. Models stream in after the first frame, so the scene is re-checked
 * every frame for its first minute; each material is converted once.
 */
const plain = new WeakMap<Material, Material>();
/**
 * The same surface as a Lambert material: colour, maps, baked light, emission
 * and transparency carried over, without the physically based specular model,
 * whose big shaders are what takes a CPU-only browser ten-plus seconds to
 * compile. Metals lose their reflections, so they're lifted a little to
 * still read as bright metal rather than going dark.
 */
function toLambert(m: MeshStandardMaterial) {
  if (isSoftMetal(m)) return softMetal(m); // metals: a cheap matcap reflection instead (softwareLook.ts)
  const out = new MeshLambertMaterial({
    name: m.name,
    color: m.color.clone().multiplyScalar(m.metalness > 0.5 ? 1.25 : 1),
    map: m.map,
    lightMap: m.lightMap,
    lightMapIntensity: m.lightMapIntensity,
    aoMap: m.aoMap,
    aoMapIntensity: m.aoMapIntensity,
    emissive: m.emissive.clone(),
    emissiveMap: m.emissiveMap,
    emissiveIntensity: m.emissiveIntensity,
    normalMap: m.normalMap,
    normalScale: m.normalScale.clone(),
    alphaMap: m.alphaMap,
    alphaTest: m.alphaTest,
    transparent: m.transparent,
    opacity: m.opacity,
    side: m.side,
    vertexColors: m.vertexColors,
    flatShading: m.flatShading,
    fog: m.fog,
    toneMapped: m.toneMapped,
    depthWrite: m.depthWrite,
    depthTest: m.depthTest,
    blending: m.blending,
    polygonOffset: m.polygonOffset,
    polygonOffsetFactor: m.polygonOffsetFactor,
    polygonOffsetUnits: m.polygonOffsetUnits,
  });
  // keep the sharper-lettering patch (crispMaps)
  out.onBeforeCompile = m.onBeforeCompile;
  out.customProgramCacheKey = m.customProgramCacheKey;
  return out;
}
function plainMaterials(scene: Object3D) {
  scene.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    const swap = (m: Material): Material => {
      if (!(m as { isMeshStandardMaterial?: boolean }).isMeshStandardMaterial) return m;
      let out = plain.get(m);
      if (!out) {
        out = toLambert(m as MeshStandardMaterial);
        plain.set(m, out);
      }
      return out;
    };
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
}
function SoftwareMaterials() {
  const scene = useThree((s) => s.scene);
  const since = useRef(0);
  // Every frame (ahead of its drawing), so a model that has just arrived is
  // swapped before it's first drawn: checked once a second, its physically
  // based shader was built first (a stall of a few hundred ms), then dropped.
  // (A walk over the scene is a fraction of a millisecond; a frame here, a tenth of a second.)
  useFrame((_, delta) => {
    since.current += delta;
    if (since.current < 60) plainMaterials(scene);
  });
  return null;
}

/**
 * Pausing the room (on the simple view) stops its frame loop, and R3F restarts
 * its clock from zero when the loop resumes. The camera's drift and the timed
 * checks that use the clock would then jump or stall (a check last made at
 * 90 s waits until the new clock passes 90 s), so the clock carries on from
 * where it stopped. Runs first in each frame (negative priority).
 */
function KeepTime() {
  const last = useRef(0);
  useFrame((state, delta) => {
    if (state.clock.elapsedTime < last.current) state.clock.elapsedTime = last.current + delta;
    last.current = state.clock.elapsedTime;
  }, -1);
  return null;
}

/**
 * The live room. `paused` holds its frame loop (no frames drawn, nothing
 * animating) while it's hidden but kept, so it's back at once.
 */
export default function Scene({ software = false, paused = false }: { software?: boolean; paused?: boolean }) {
  const router = useRouter();
  const pathname = usePath();
  const station = stationIndex(pathname);
  const focused = station >= 0;
  const dof = useRef<DepthOfFieldEffect>(null);
  // Phones get fewer effects so they stay smooth.
  const [lite] = useState(() => window.matchMedia("(max-width: 767px)").matches);
  // Without a GPU (software WebGL) every pixel is drawn on the CPU and frames
  // stall the page, so draw at 1x with no realtime shadows or extra smoothing
  // passes; the tone mapping stays, so colours match.
  const [ready, setReady] = useState(false);
  // whether the room's own light (RoomReflections) has been captured yet
  const [bounce, setBounce] = useState(false);
  const onReady = useCallback(() => setReady(true), []);
  // whether the first frame has been drawn (see Reveal)
  const [drawn, setDrawn] = useState(false);
  const onDrawn = useCallback(() => {
    setDrawn(true);
    markRoomReady();
  }, []);
  useEffect(() => resetRoomReady, []);
  // the loading ball rests until the room drawn in software has drawn (see holdLoader)
  useEffect(() => {
    if (!software || drawn) return;
    holdLoader(true);
    return () => holdLoader(false);
  }, [software, drawn]);
  // Resolution adapts to the device: start at the screen's density (up to 2x),
  // and if frames run slow (a weak GPU, a big 4K window), step down towards 1x;
  // step back up when there's headroom again.
  // Without a GPU every pixel is shaded on the CPU, so the room draws at three
  // quarters of the window's resolution there (about 45% fewer pixels); the
  // lettering, cards and links are page text on top and stay sharp.
  const [dpr, setDpr] = useState(() => (software ? 0.75 : Math.min(window.devicePixelRatio || 1, 2)));

  return (
    <>
    <Canvas
      // Hold rendering until shaders have compiled in the background, and while paused.
      frameloop={ready && !paused ? "always" : "never"}
      // Plain PCF shadow maps: three r187 dropped the soft type (asking for it
      // logged a warning on every load and gave this anyway). The spot's
      // shadow radius keeps the edges soft.
      shadows={software ? false : "percentage"}
      // Up to 2x (phone screens are 3x; a 1.5x cap made lettering soft), lowered
      // by the PerformanceMonitor below when a device can't keep up. Phones skip
      // MSAA instead, which is where their frame time would go.
      dpr={dpr}
      // A near plane this tight was wasting depth precision and made layered
      // surfaces (wall washes, decals) flicker; nothing gets closer than ~0.4m.
      camera={{ position: homeView.position, fov: 45, near: 0.3, far: 40 }}
      // Tone mapping itself happens in the effects chain below (the composer turns
      // the renderer's own off); this exposure feeds it.
      gl={{ antialias: false, toneMappingExposure: LOOK.exposure }}
      // Clicking anything that isn't an object takes you back to the room
      // (not while the camera is still gliding in: mid-move the spot under
      // the pointer is often bare room, and an impatient second click there
      // undid the first).
      onPointerMissed={(e) => {
        if (focused && !ignoreClick(null, e)) router.push("/");
      }}
    >
      {!software ? (
        <PerformanceMonitor
          onDecline={() => setDpr((d) => Math.max(1, +(d - 0.25).toFixed(2)))}
          onIncline={() => setDpr((d) => Math.min(Math.min(window.devicePixelRatio || 1, 2), +(d + 0.25).toFixed(2)))}
          flipflops={3}
          onFallback={() => setDpr(1)}
        />
      ) : null}
      <KeepTime />
      <color attach="background" args={[LOOK.sky]} />
      <fog attach="fog" args={[LOOK.sky, ...LOOK.fog]} />
      {SURFACES.map((surface) => (
        <Suspense key={surface} fallback={null}>
          <Prefetch surface={surface} />
        </Suspense>
      ))}
      <Suspense fallback={null}>
        <Lights bounce={bounce} />
        <Room />
        <Wear />
        <Lockers />
        <TrophyCabinet />
        <BootRoom />
        <Whiteboard />
        <Tunnel />
        <Props />
        <Personal />
        <Warmup onReady={onReady} software={software} />
        {ready && !drawn ? <Reveal onDrawn={onDrawn} /> : null}
        <ShadowManager />
        {/* not in software rendering, where every capture is drawn on the CPU */}
        <RoomReflections active={ready && !software} onCaptured={setBounce} />
        <Ball />
        {software ? <SoftwareMaterials /> : null}
        {/* Soft reflections for the metal and gold, generated locally (not without a GPU:
            the plain materials there don't reflect, and building it costs seconds) */}
        {software ? null : <RoomEnvironment resolution={128} intensity={0.45}>
          <Lightformer intensity={3} position={[0, 4, 0]} rotation-x={Math.PI / 2} scale={[8, 4, 1]} />
          <Lightformer intensity={2} position={[-5, 2, 2]} rotation-y={Math.PI / 2} scale={[4, 2, 1]} />
          <Lightformer intensity={2} position={[5, 2, 2]} rotation-y={-Math.PI / 2} scale={[4, 2, 1]} />
          <Lightformer intensity={2.5} color="#ffe6c4" position={[0, 2, 9]} scale={[10, 3, 1]} />
        </RoomEnvironment>}
      </Suspense>
      <CameraRig />
      {!lite && !software ? <FocusPuller effect={dof} station={station} /> : null}
      {/* 4x multisampling smooths geometric edges (light strips, glass frames, shelf
          noses) far better than SMAA alone, which left them stair-stepped and dotted.
          Phones keep SMAA only: their dense screens hide jaggies and MSAA costs fill rate. */}
      <EffectComposer multisampling={lite || software ? 0 : 4} enableNormalPass={false}>
        {/* Close-ups get a soft background, like a real lens (desktop only: phones keep their frame time).
            Always mounted on desktop, eased to no blur in the overview by FocusPuller: mounting it only
            in close-ups rebuilt the multisampled composer on the way out, and on GPU Chrome and Safari
            that left the canvas frozen on the close-up (invalid depth/stencil blit) while the page went home. */}
        {!lite && !software ? <DepthOfField ref={dof} focusDistance={FOCUS[0]} focusRange={3} bokehScale={0} /> : null}
        {/* The composer switches the renderer's tone mapping off, so without this the
            room had none: highlights clipped flat (the white light strips) and the
            pale walls washed out. Neutral rolls highlights off gently while keeping
            the club navy, white and gold true to colour. */}
        <ToneMapping mode={ToneMappingMode.NEUTRAL} />
        {/* A gentle film-style grade: pure, saturated navy and blue read as
            animation, so colour is eased back a little and contrast nudged up.
            Club colours and lettering stay true (filmic AgX was tried and
            turned the navy grey). */}
        <HueSaturation saturation={LOOK.saturation} />
        <BrightnessContrast contrast={LOOK.contrast} brightness={LOOK.brightness} />
        {LOOK.warmth ? <WarmthEffect warmth={LOOK.warmth} /> : null}
        {LOOK.post === "print" ? <PrintEffect /> : null}
        <Vignette offset={0.32} darkness={LOOK.vignette} />
        {/* SMAA softens small lettering, so only phones (no MSAA) use it */}
        {lite && !software ? <SMAA /> : null}
      </EffectComposer>
    </Canvas>
    </>
  );
}
