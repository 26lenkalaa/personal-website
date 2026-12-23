"use client";

import { usePath } from "@/lib/usePath";
import { useFrame, useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { MathUtils, Vector2, Vector3, type PerspectiveCamera } from "three";
import { homeView, stationFor, type View } from "@/content/stations";
import { prefersReducedMotion } from "./helpers";
import { ROOM, TUNNEL } from "./Room";
import { FLOOR_FRONT } from "./Wear";

const pos = new Vector3();
const look = new Vector3();
const dir = new Vector3();
const right = new Vector3();
const up = new Vector3(0, 1, 0);
const door = new Vector3();
// where the camera is headed (the station's own spot, before the tunnel's waypoints and the drift)
const goal = new Vector3();
const goalLook = new Vector3();

// How quickly moves ease in (per second): a little more patience than linear, like a dolly.
const MOVE_RATE = 1.9;
// How far the mouse sways the camera sideways in the overview.
const SWAY = 0.1;
// The overview is framed like a camera operator's shot rather than a
// dead-centre diorama: the camera stands near the front of the room and a
// little left of centre (homeView), so the bench run is seen slightly
// side-on and the tunnel opens up to the pitch at its end, and it zooms its
// lens in until the room's width just fits. From back there a longer lens
// takes in the same width with far less of the empty ceiling and carpet.
// The width that must fit (x, z): the boot-room shelf's front end on the left
// and the tactics board's front post on the right (its RESUME sign is inside that).
const FIT_LEFT: [number, number] = [-4.52, -1.33];
const FIT_RIGHT: [number, number] = [4.57, -0.46];
// a little spare at each edge (radians), so the mouse sway can't push them out
const FIT_MARGIN = 0.012;
// The close-ups' lens (the Canvas's own, in Scene.tsx). The overview never
// goes wider: narrower screens (phones) keep this one and pan across the room.
const STATION_FOV = 45;
const MAX_TAN = Math.tan(MathUtils.degToRad(STATION_FOV / 2));
// The overview's height in frame is set by the BLOG sign's top (the highest
// thing on the left), so it clears the name and links in the top-left corner.
const AIM = new Vector3(-4.3, 2.56, -2.2);
// how far down the screen the sign's top sits: just under the header on desktop
// (about 240 px tall), lower on tall screens, where the room sits in the middle
const HEADER_PX = 275;
const aimFraction = (aspect: number) => MathUtils.lerp(0.38, 0.32, MathUtils.smoothstep(aspect, 0.75, 1.3));
// The woven crest and its circle on the carpet stay whole in the overview: the
// circle's front edge (plus a little carpet) sits at least EDGE_PX above the
// bottom of the screen, or just above the link bar where there's one (a phone
// on its side, a short window; its hint is only a line of text, which may sit
// over the carpet). Where the room's width leaves too little height for that,
// the room rises first, its signs up to HEADER_MIN_PX from the top (a phone on
// its side: just under its intro strip), and only then does the lens widen, as
// little as fits and by MAX_WIDEN at most: any more and the room gets too small
// to read. Where even that wouldn't fit (a short window, whose link bar sits
// right over the crest), it doesn't widen at all.
const FLOOR_Z = FLOOR_FRONT + 0.1;
const EDGE_PX = 24;
const DOCK_GAP_PX = 10;
const HEADER_MIN_PX = 250;
const SIDEWAYS_INTRO_GAP = 10;
const MAX_WIDEN = 1.2;
// how far ahead the overview looks: about the lockers, so the sway pivots on them
const LOOK_DISTANCE = 11;
// FocusCard: 380px wide + 32px margin, beside the object on landscape screens 768px and up.
const CARD_PX = 380 + 32;
// A phone on its side (landscape, 500px tall or less, whatever its width):
// the card stands beside the object there too, narrower (FocusCard's
// `sideways:` width, min(380px, 46vw)) and 12px from the edge.
const SIDEWAYS_MAX_H = 500;
const sidewaysCardPx = (width: number) => Math.min(380, width * 0.46) + 24;
// Phones and portrait tablets have the card along the bottom instead (see
// FocusCard): the object is framed in the space between the Back button and
// the card's top edge, measured from the page, since cards differ in height
// (Contact's is short, Resume's long) and grow when opened.
const BACK_BUTTON_PX = { phone: 60, tall: 72 };
// how much of that space a station's subject may fill (the rest is a margin)
const FILL = 0.9;

// A phone held upright sees the overview through a tall, narrow window: the
// widest lens takes in the room's width only as a thin band across the middle
// of the screen, under a slab of empty ceiling, over a slab of dark carpet,
// its lettering small and its objects small to tap. Instead the lens closes in
// until the room fills the space between the intro (top) and the dock (bottom):
// from the ceiling line over the lockers down to the crest's front edge on the
// carpet. It starts on my locker, 19, in the middle of the five, and the
// visitor drags to look along the room (see `around`).
const UPRIGHT_TOP_Y = 3.3; // the ceiling line on the back wall (m)
const UPRIGHT_FLOOR_Z = FLOOR_Z; // the front edge of the woven crest's circle on the carpet
const MY_LOCKER: [number, number] = [0, ROOM.BACK + 0.25]; // its x and z
// The intro's bottom edge and the dock's top edge, measured (these until
// they're on screen: px from the top, and from the bottom), and the room
// left clear over the dock for the hint above it ("Tap anything").
const INTRO_PX = 140;
const DOCK_PX = 72;
const HINT_PX = 34;

/**
 * Looking around the overview: wherever the room is wider than the screen (a
 * phone held upright, a portrait tablet), a drag sideways turns the camera
 * along it, following the finger, and a flick glides on and slows, with a
 * soft stop at either end. Only the overview's aim turns; the lens and the
 * camera's place stay put. Taps still open what they land on; a drag, or a
 * tap that stops a glide, opens nothing.
 */
const around = {
  /** radians added to the overview's aim (positive turns right), and how far it may go each way */
  offset: 0,
  min: 0,
  max: 0,
  /** the glide after a flick (radians a second) */
  velocity: 0,
  /** radians per pixel dragged, so the room keeps pace with the finger */
  perPx: 0,
  /** whether the room is wider than the screen right now (set each frame) */
  enabled: false,
  /** the pointer dragging, if any (-1: none) */
  pointer: -1,
  lastX: 0,
  lastT: 0,
  moved: 0,
  /** this press stopped a glide, so it isn't a tap on what's under it */
  caught: false,
  /** the visitor has looked around: a mouse's slow automatic pan stops for good */
  dragged: false,
  /** the click that ends a drag opens nothing */
  swallowClick: false,
  /** the last pointer was a finger or a pen: no mouse parallax */
  touch: false,
  /** the first look at the room starts a touch to the right and settles on the locker, at this time (s) */
  settleAt: -1,
};
// how far a press moves before it's a drag, not a tap (px)
const DRAG_PX = 8;
// how quickly a flick's glide slows (per second), and how far past either end a drag can pull (radians)
const GLIDE = 3.2;
const OVERPULL = 0.06;

/** The overview's look-around: one step of its glide, and its spring back from past either end. */
function stepAround(dt: number, now: number) {
  const a = around;
  if (a.pointer >= 0) return; // the finger has it
  if (a.settleAt >= 0 && now > a.settleAt) {
    a.offset *= Math.exp(-dt * 1.5);
    if (Math.abs(a.offset) < 1e-4) a.settleAt = -1;
  }
  if (a.velocity) {
    a.offset += a.velocity * dt;
    a.velocity *= Math.exp(-dt * GLIDE);
    if (Math.abs(a.velocity) < 0.004) a.velocity = 0;
  }
  const edge = MathUtils.clamp(a.offset, a.min, a.max);
  if (edge !== a.offset) {
    a.velocity = 0;
    a.offset += (edge - a.offset) * (1 - Math.exp(-dt * 12));
    if (Math.abs(edge - a.offset) < 1e-4) a.offset = edge;
  }
}

/** Listens for the drags that look around the overview (see `around`). */
function useLookAround() {
  const canvas = useThree((state) => state.gl.domElement);
  useEffect(() => {
    const a = around;
    const down = (e: PointerEvent) => {
      a.touch = e.pointerType !== "mouse";
      if (e.target !== canvas || !e.isPrimary) return;
      a.swallowClick = false;
      if (!a.enabled) return;
      a.caught = Math.abs(a.velocity) > 0.05 || (a.settleAt >= 0 && Math.abs(a.offset) > 0.01);
      a.velocity = 0;
      a.settleAt = -1;
      a.pointer = e.pointerId;
      a.lastX = e.clientX;
      a.lastT = e.timeStamp;
      a.moved = 0;
    };
    const move = (e: PointerEvent) => {
      a.touch = e.pointerType !== "mouse";
      if (e.pointerId === a.pointer) {
        const dx = e.clientX - a.lastX;
        a.moved += Math.abs(dx);
        if (a.moved > DRAG_PX) {
          a.dragged = true;
          // dragged left, the room follows the finger left: the camera turns right
          let turn = -dx * a.perPx;
          // past either end the room comes along reluctantly, and only so far
          if ((a.offset > a.max && turn > 0) || (a.offset < a.min && turn < 0)) turn *= 0.35;
          a.offset = MathUtils.clamp(a.offset + turn, a.min - OVERPULL, a.max + OVERPULL);
          const dt = Math.max(e.timeStamp - a.lastT, 1) / 1000;
          a.velocity = a.velocity * 0.2 + (turn / dt) * 0.8;
        }
        a.lastX = e.clientX;
        a.lastT = e.timeStamp;
      }
      // The room's own pointer handling never sees a finger move: it lit the
      // labels of whatever slid under a dragging finger, one after another.
      // (A tap still reaches it, from its press and its click.)
      if (a.touch && e.target === canvas) e.stopPropagation();
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId !== a.pointer) return;
      a.pointer = -1;
      // held still before letting go: no glide (nor ever, with reduced motion)
      if (e.timeStamp - a.lastT > 90 || a.moved <= DRAG_PX || prefersReducedMotion()) a.velocity = 0;
      a.swallowClick = a.moved > DRAG_PX || a.caught;
    };
    const click = (e: MouseEvent) => {
      if (a.swallowClick && e.target === canvas) e.stopPropagation();
      a.swallowClick = false;
    };
    // (capture, on the window: ahead of the room's own handlers on the canvas)
    window.addEventListener("pointerdown", down, true);
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
    window.addEventListener("pointercancel", up, true);
    window.addEventListener("click", click, true);
    return () => {
      window.removeEventListener("pointerdown", down, true);
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
      window.removeEventListener("pointercancel", up, true);
      window.removeEventListener("click", click, true);
    };
  }, [canvas]);
}
// The tunnel: a corridor 1.2 m wide going back from the opening in the back wall.
// Moving straight to or from its view cut through its walls and the lockers
// beside it, and partway along looked square at a side wall. Instead the camera
// lines up in front of the opening first and dollies in along the corridor
// (and backs out along it, still facing down it, before turning away).
const TUNNEL_FRONT = ROOM.BACK + 1.4; // where the camera lines up, in the room
const INSIDE = ROOM.BACK + 0.3; // camera z past this, near the axis: in the corridor
// Contact's view is the walk-out, 2-odd metres short of the pitch. Lining up
// aims only just inside the opening (aiming the whole way pulled the camera in
// before it was lined up, past the light columns); once in the corridor, the
// target walks ahead of the camera by the same gap, so it carries on down at
// a steady pace and settles at the end. It backs out at a brisker pace.
const MOUTH = ROOM.BACK - 0.55;
const WALK_LEAD = INSIDE - MOUTH;
const BACK_LEAD = 1.6;
// Heading in, the camera only starts down the corridor once it's in front of
// the opening: within this angle (radians, seen from the opening) of its axis.
// Started any wider, it came in at a slant, its last second a close-up of the
// plain wall beside the door.
const LINED_UP = [0.1, 0.35];
// how quickly it turns to face the doorway on its way there (per second; moves ease at MOVE_RATE)
const TURN_TO_DOOR = 3;
// Heading out, it backs along the corridor until this far into the room before
// turning to where it's going (the boot room's corner is 2 m out, beside the
// corridor's line, so it turns before then).
const BACK_OUT = [0.6, 1.7];

/**
 * The camera's move to a station, so a click made while it's still gliding
 * isn't taken for a new choice. Mid-move the room slides under a resting
 * pointer: an impatient second click on a trophy found empty room there (which
 * reads as "back to the room"), and one on the boot room found a clipping that
 * had slid under the pointer, and opened the post.
 */
const travel = { moving: false, href: null as string | null, x: 0, y: 0, at: -Infinity };
// Right after a click the page may not have changed yet, so the camera hasn't
// set off: a second click this soon is a repeat of the first.
const REPEAT_MS = 700;
// how near the first click a second one is at the same spot (CSS pixels)
const SAME_SPOT_PX = 40;

type Click = { clientX: number; clientY: number };

/** A hotspot calls this when its click sends the camera off to its page. */
export function noteClickMove(href: string, e: Click) {
  travel.href = href;
  travel.x = e.clientX;
  travel.y = e.clientY;
  travel.at = performance.now();
}

/**
 * Whether to ignore a click, on the object for `href` (null: on nothing),
 * because the camera is still on its way to a station. Ignored then: clicks on
 * nothing, and repeats of the click that set it off, on the same object (or
 * one of its own, like a clipping on the boot room) or at the same spot.
 * Anything else clicked on purpose mid-move still counts.
 */
export function ignoreClick(href: string | null, e: Click) {
  if (!travel.moving && performance.now() - travel.at > REPEAT_MS) return false;
  if (href === null) return true;
  // (a move started from the keyboard or the page's links has no first click)
  if (travel.href === null) return false;
  const same = href === travel.href || href.startsWith(travel.href + "/");
  return same || Math.hypot(e.clientX - travel.x, e.clientY - travel.y) < SAME_SPOT_PX;
}

// A fingertip is no pointer: a tap that lands just off an object (the strip
// of wall between a sign and its locker, a gap between two trophies) counts
// as a tap on the nearest one within this far (px), looked for in rings
// around it. A miss on a station's page reads as "back to the room", so a
// near-miss there used to throw the visitor out of the cabinet.
const SLOP_PX = [10, 20];
const probe = new Vector2();

/** Widens taps by a finger's width (see SLOP_PX). Mouse clicks are left exact. */
function useTapSlop() {
  const get = useThree((state) => state.get);
  const setEvents = useThree((state) => state.setEvents);
  useEffect(() => {
    const exact = get().events.compute;
    if (!exact) return;
    setEvents({
      compute(event, state, previous) {
        exact(event, state, previous);
        // (Safari's click after a tap is a plain mouse event: the press before it says it was a finger)
        const kind = (event as PointerEvent).pointerType;
        const finger = kind ? kind !== "mouse" : around.touch;
        if (!finger || (event.type !== "pointerdown" && event.type !== "pointerup" && event.type !== "click")) return;
        const targets = state.internal.interaction;
        if (!targets.length || state.raycaster.intersectObjects(targets, true).length) return;
        const { x, y } = state.pointer;
        for (const r of SLOP_PX) {
          for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            probe.set(x + (Math.cos(a) * r * 2) / state.size.width, y + (Math.sin(a) * r * 2) / state.size.height);
            state.raycaster.setFromCamera(probe, state.camera);
            if (state.raycaster.intersectObjects(targets, true).length) {
              state.pointer.copy(probe);
              return;
            }
          }
        }
        // nothing that near: the tap stands where it landed
        state.raycaster.setFromCamera(state.pointer, state.camera);
      },
    });
    return () => setEvents({ compute: exact });
  }, [get, setEvents]);
}

/** Glides the camera to whichever object the current page belongs to. */
export function CameraRig() {
  const pathname = usePath();
  const station = stationFor(pathname);
  const currentLook = useRef(new Vector3(...homeView.look));
  // the first frame cuts straight to its view (the overview's framing, or a
  // deep link's station), rather than zooming in from the Canvas's lens: the
  // page's still of that view is what the loader fades off (StillRoom)
  const started = useRef(false);
  // The card's top edge on screen, re-measured a few times a second.
  const card = useRef({ at: -1, top: null as number | null });
  // How far the picture is shifted up (px), eased: with the card below, the
  // lens is shifted rather than the camera lowered, so the subject sits in the
  // space above the card and the camera keeps its height.
  const shift = useRef(0);
  // The intro's bottom edge and the dock's top on a phone, re-measured now and then.
  const hud = useRef({ at: -1, intro: INTRO_PX, dock: -1 });
  // the look-around's turn as of the last overview frame (null: not in the overview)
  const lastTurn = useRef<number | null>(null);
  useLookAround();
  useTapSlop();

  useFrame((state, delta) => {
    const camera = state.camera as PerspectiveCamera;
    const { pointer, size } = state;
    const aspect = size.width / size.height;
    const tanHalf = Math.tan(MathUtils.degToRad(camera.fov / 2));

    // the lens: the close-ups' own, unless the overview below zooms in
    let fov = STATION_FOV;
    let lift = 0;
    let snap = false;
    const first = !started.current;
    started.current = true;
    const reduced = prefersReducedMotion();
    if (station) {
      // Same test as FocusCard's layout: the card is beside the object on
      // landscape screens 768px and up, and on any phone on its side; below
      // it on phones held upright and on anything taller than wide.
      const side = size.width > size.height && (size.width >= 768 || size.height <= SIDEWAYS_MAX_H);
      const cardBelow = !side;
      const phone = size.width < 768;
      // a station's own item (a trophy lifted out of the cabinet) has its own close-up
      const item = pathname !== station.href;
      const view: View =
        (cardBelow && item && "itemView" in station && station.itemView) ||
        (phone && "phoneView" in station && station.phoneView) ||
        (cardBelow && !phone && "tallView" in station && station.tallView) ||
        station.view;
      pos.set(...view.position);
      look.set(...view.look);
      if (!cardBelow) {
        // Turn the view a little so the object sits beside the card, not under it.
        // Only the look target moves: sliding the camera could push it into nearby objects.
        const k = "cardShift" in station ? (station.cardShift ?? 1) : 1;
        dir.subVectors(look, pos);
        const dist = dir.length();
        right.crossVectors(dir.normalize(), up).normalize();
        const cardPx = size.height <= SIDEWAYS_MAX_H ? sidewaysCardPx(size.width) : CARD_PX;
        const shiftBy = ((cardPx / 2) / (size.width / 2)) * dist * tanHalf * aspect * k;
        look.addScaledVector(right, shiftBy);
      } else {
        // The card sits at the bottom, so the subject goes in the space above
        // it, between the Back button and the card's top edge.
        const now = state.clock.elapsedTime;
        if (now - card.current.at > 0.25) {
          const el = document.querySelector("[data-focus-card]");
          // (a phone's card opened up to read is measured as it sits closed:
          // opened, it covers the room, and the camera stays where it was)
          if (!el?.hasAttribute("data-sheet-open")) card.current = { at: now, top: el ? el.getBoundingClientRect().top : null };
        }
        const top = phone ? BACK_BUTTON_PX.phone : BACK_BUTTON_PX.tall;
        const bottom = Math.max((card.current.top ?? size.height * 0.55) - 16, top + 80);
        // Back away along the view's line until the subject fits that space:
        // on a phone it's often less than a third of the screen.
        if (view.fit) {
          const [w, h] = view.fit;
          const near = pos.distanceTo(look);
          const fitH = (h * size.height) / (2 * MAX_TAN * FILL * (bottom - top));
          const fitW = w / (2 * MAX_TAN * aspect * FILL);
          const d = MathUtils.clamp(Math.max(fitH, fitW), near, view.maxDistance ?? near);
          dir.subVectors(pos, look).normalize();
          pos.copy(look).addScaledVector(dir, d);
        }
        // and shift the lens so the subject's middle is that space's middle
        lift = size.height / 2 - (top + bottom) / 2;
      }
    } else {
      pos.set(...homeView.position);
      // The lens that just fits the room's width from here, turned to centre on it.
      const toLeft = Math.atan2(FIT_LEFT[0] - pos.x, pos.z - FIT_LEFT[1]) - FIT_MARGIN;
      const toRight = Math.atan2(FIT_RIGHT[0] - pos.x, pos.z - FIT_RIGHT[1]) + FIT_MARGIN;
      const half = (toRight - toLeft) / 2;
      const now = state.clock.elapsedTime;
      let tanV: number;
      let yaw: number;
      let pitch: number;
      // the BLOG sign's top, px from the top of the screen (not upright)
      let aimTop = 0;
      const upright = size.width < 768 && size.height > size.width;
      if (now - hud.current.at > 0.5) {
        const intro = document.querySelector("[data-intro]")?.getBoundingClientRect();
        // (on a desktop screen the link bar is hidden: no box)
        const dock = document.querySelector("[data-dock]")?.getBoundingClientRect();
        hud.current = {
          at: now,
          intro: intro ? intro.bottom : INTRO_PX,
          dock: dock && dock.height > 0 ? dock.top : upright ? size.height - DOCK_PX : -1,
        };
      }
      if (upright) {
        // A phone held upright (see UPRIGHT_TOP_Y): aimed at my locker, the
        // lens and the tilt that put the ceiling line just under the intro and
        // the crest's front edge just over the dock. Worked out for the
        // starting aim, so the lens doesn't breathe as the visitor looks around.
        yaw = Math.atan2(MY_LOCKER[0] - pos.x, pos.z - MY_LOCKER[1]);
        const c = Math.cos(yaw);
        // (their angles above and below level)
        const rise = Math.atan2(UPRIGHT_TOP_Y - pos.y, (pos.z - ROOM.BACK) / c);
        const drop = Math.atan2(-pos.y, (pos.z - UPRIGHT_FLOOR_Z) / c);
        // where on screen each goes, from 1 (top edge) to -1 (bottom edge)
        const uTop = 1 - (2 * (hud.current.intro + 8)) / size.height;
        const uBottom = 1 - (2 * (hud.current.dock - HINT_PX)) / size.height;
        // The narrowest lens that fits both (a wider one only fits them more
        // easily, so halve the interval until it's found).
        const miss = (t: number) => Math.tan(drop - rise + Math.atan(uTop * t)) - uBottom * t;
        let lo = 0.05;
        let hi = MAX_TAN;
        if (miss(hi) <= 0) lo = hi;
        else
          for (let i = 0; i < 24; i++) {
            const mid = (lo + hi) / 2;
            if (miss(mid) > 0) hi = mid;
            else lo = mid;
          }
        tanV = (lo + hi) / 2;
        pitch = rise - Math.atan(uTop * tanV);
        // how far it can turn before either end of the room reaches the screen's edge
        const seen = Math.atan(tanV * aspect);
        around.min = Math.min(0, toLeft + seen - yaw);
        around.max = Math.max(0, toRight - seen - yaw);
        // The first look starts a touch to the right and settles on my locker
        // once the room is up, a hint that there's more to either side.
        // (Not for automated browsers, whose tests aim at objects on screen.)
        if (first && !reduced && !navigator.webdriver && around.max > 0) {
          around.offset = Math.min(around.max, 0.12);
          around.settleAt = now + 1.2;
        }
      } else {
        tanV = Math.min(Math.tan(half) / aspect, MAX_TAN);
        yaw = (toLeft + toRight) / 2;
        // Where the BLOG sign's top goes (on a phone on its side, under its
        // one-line intro rather than a desktop's header), then the woven
        // crest's circle kept in frame under it (see FLOOR_Z).
        const sideways = size.height <= SIDEWAYS_MAX_H;
        const header = size.width >= 768 && !sideways ? HEADER_PX : 0;
        aimTop = Math.max(header, size.height * aimFraction(aspect));
        const highest = Math.min(aimTop, sideways ? hud.current.intro + SIDEWAYS_INTRO_GAP : HEADER_MIN_PX);
        const bottom = hud.current.dock >= 0 ? hud.current.dock - DOCK_GAP_PX : size.height - EDGE_PX;
        // (their angles above and below level, straight ahead of the room's middle)
        const fx = Math.sin(yaw);
        const fz = -Math.cos(yaw);
        const rise = Math.atan2(AIM.y - pos.y, (AIM.x - pos.x) * fx + (AIM.z - pos.z) * fz);
        const drop = Math.atan2(-pos.y, -pos.x * fx + (FLOOR_Z - pos.z) * fz);
        const u = (px: number) => 1 - (2 * px) / size.height;
        const uBottom = u(bottom);
        // the circle's front edge, with the sign's top at `top` (1: top edge, -1: bottom edge)
        const floorAt = (top: number, t: number) => Math.tan(drop - rise + Math.atan(u(top) * t)) / t;
        if (floorAt(aimTop, tanV) < uBottom) {
          // Raise the room until it's in, as far as the sign's top may go...
          const raised = (1 - Math.tan(rise - drop + Math.atan(uBottom * tanV)) / tanV) * (size.height / 2);
          aimTop = Math.max(raised, highest);
          if (floorAt(aimTop, tanV) < uBottom) {
            // ...then widen the lens, as little as fits (halving the interval),
            // if a lens no more than MAX_WIDEN wider fits at all
            let lo = tanV;
            let hi = Math.min(MAX_TAN, tanV * MAX_WIDEN);
            if (floorAt(aimTop, hi) >= uBottom) {
              for (let i = 0; i < 20; i++) {
                const mid = (lo + hi) / 2;
                if (floorAt(aimTop, mid) >= uBottom) hi = mid;
                else lo = mid;
              }
              tanV = hi;
            }
          }
        }
        // Tall screens can't fit it even at the widest lens: it pans slowly
        // across (with a mouse, until the visitor drags), or the visitor drags.
        const pan = Math.max(0, half - Math.atan(tanV * aspect));
        around.min = -pan;
        around.max = pan;
        if (!reduced && !around.dragged && !around.touch) yaw += Math.sin(now * 0.15) * pan;
        pitch = 0; // set below, once the aim is known
      }
      around.enabled = around.max - around.min > 1e-3;
      around.perPx = (2 * tanV * aspect) / size.width;
      stepAround(Math.min(delta, 0.1), now);
      yaw += around.offset;
      fov = MathUtils.radToDeg(2 * Math.atan(tanV));
      const fx = Math.sin(yaw);
      const fz = -Math.cos(yaw);
      if (!upright) {
        // Tilt so the BLOG sign's top lands where it should on screen (aimTop).
        const depth = (AIM.x - pos.x) * fx + (AIM.z - pos.z) * fz;
        pitch = Math.atan2(AIM.y - pos.y, depth) - Math.atan((1 - (2 * aimTop) / size.height) * tanV);
      }
      const ahead = Math.cos(pitch) * LOOK_DISTANCE;
      look.set(pos.x + fx * ahead, pos.y + Math.sin(pitch) * LOOK_DISTANCE, pos.z + fz * ahead);
      snap = first;
    }
    goal.copy(pos);
    goalLook.copy(look);
    if (first) snap = true;

    // In and out of the tunnel along its corridor (see TUNNEL_FRONT). Reduced
    // motion and the first frame cut straight to the spot, so there's no path to plan.
    const cam = camera.position;
    let lookRate = MOVE_RATE;
    if (!reduced && !snap) {
      const off = Math.abs(cam.x - TUNNEL.x);
      const out = cam.z - ROOM.BACK; // how far into the room (negative: in the corridor)
      const inside = cam.z < INSIDE && off < TUNNEL.width * 0.75;
      if (pos.z < ROOM.BACK && !inside) {
        // Heading in: make for the spot in front of the opening, and only let
        // the target slide down the corridor as the camera comes round in
        // front of it (smoothly, so the move never stops and starts). The
        // camera turns to the doorway first, like an operator walking up to
        // it, rather than sliding sideways along the wall with the door at
        // the edge of the picture; once lined up it looks down the corridor.
        // (Simulated from every station: the camera is within 0.26 m of the
        // corridor's line for its last 1.2 m to the door, and never nearer the
        // lockers, the boot room or the door's sides than 0.5 m.)
        const angle = Math.atan2(off, Math.max(out, 0.01));
        const lined = 1 - MathUtils.smoothstep(angle, LINED_UP[0], LINED_UP[1]);
        pos.x = TUNNEL.x;
        pos.z = TUNNEL_FRONT + (Math.max(pos.z, MOUTH) - TUNNEL_FRONT) * lined;
        // (aimed well beyond the doorway, on the line through it, so the turn
        // isn't slowed by sweeping the aim along the wall)
        door.set(TUNNEL.x - cam.x, 0, ROOM.BACK - cam.z).normalize().multiplyScalar(6);
        look.lerp(door.add(dir.set(TUNNEL.x, look.y, ROOM.BACK)), 1 - lined);
        lookRate = TURN_TO_DOOR;
      } else if (pos.z < ROOM.BACK) {
        // In the corridor: walk on down it (see MOUTH).
        pos.z = Math.max(pos.z, cam.z - WALK_LEAD);
      } else if (out < BACK_OUT[1] && off < 0.9) {
        // Heading out: back out along the corridor at a brisk pace (see
        // MOUTH), still facing down it, and turn to where it's going once well
        // clear of the door (rather than a slab of the wall beside it filling
        // the picture).
        const w = MathUtils.smoothstep(out, BACK_OUT[0], BACK_OUT[1]);
        pos.lerp(dir.set(TUNNEL.x, cam.y, Math.min(TUNNEL_FRONT + 0.8, cam.z + BACK_LEAD)), 1 - w);
        look.lerp(dir.set(TUNNEL.x, cam.y - 0.15, cam.z - 4.5), 1 - w);
      }
    }

    // A broadcast camera never sits dead still: a slow, barely-there drift
    // (a few centimetres, out-of-phase waves so it never visibly repeats).
    // Much smaller in close-ups, where lettering has to stay steady.
    // (held still for automated browsers, whose tests aim at objects on screen)
    if (!reduced && !navigator.webdriver) {
      const e = state.clock.elapsedTime;
      const k = station ? 0.2 : 1;
      pos.x += (Math.sin(e * 0.23) * 0.022 + Math.sin(e * 0.071 + 1.3) * 0.014) * k;
      pos.y += (Math.sin(e * 0.17 + 0.6) * 0.01 + Math.sin(e * 0.053) * 0.006) * k;
      look.x += Math.sin(e * 0.11 + 2.1) * 0.03 * k;
      look.y += Math.sin(e * 0.13 + 0.4) * 0.012 * k;
    }

    // A hint of parallax from the mouse, just enough to feel alive. (Not from
    // a finger: the room would lurch towards every tap, and along with a drag.)
    const sway = reduced || around.touch ? 0 : station ? 0.015 : SWAY;
    pos.x += pointer.x * sway;
    pos.y += pointer.y * sway * 0.3;

    // Ease with a little more patience than linear, so moves feel like a dolly.
    // Reduced motion: cut straight to the spot instead of gliding. A long frame
    // counts for up to a quarter of a second: capped at a twentieth, a visitor
    // without a GPU (about one frame a second) waited ~40 s for each move.
    const t = reduced || snap ? 1 : 1 - Math.exp(-Math.min(delta, 0.25) * MOVE_RATE);
    camera.position.lerp(pos, t);
    // the lens zooms along with the move, and shifts with it
    const zoom = Math.abs(camera.fov - fov) > 1e-3;
    if (zoom) camera.fov += (fov - camera.fov) * t;
    shift.current += (lift - shift.current) * t;
    if (lift === 0 && Math.abs(shift.current) < 0.5) shift.current = 0;
    const v = camera.view;
    if (shift.current !== 0) {
      if (!v?.enabled || Math.abs(v.offsetY - shift.current) > 0.05 || v.fullWidth !== size.width || v.fullHeight !== size.height) {
        // (which also updates the projection)
        camera.setViewOffset(size.width, size.height, 0, shift.current, size.width, size.height);
      } else if (zoom) camera.updateProjectionMatrix();
    } else if (v?.enabled) camera.clearViewOffset();
    else if (zoom) camera.updateProjectionMatrix();
    // A look-around turns the view at once, with the finger, rather than
    // being eased in like a move: what the camera is looking at turns with it.
    const turn = station ? null : around.offset;
    if (turn !== null && lastTurn.current !== null && turn !== lastTurn.current) {
      dir.subVectors(currentLook.current, camera.position).applyAxisAngle(up, lastTurn.current - turn);
      currentLook.current.copy(camera.position).add(dir);
    }
    lastTurn.current = turn;
    currentLook.current.lerp(look, lookRate === MOVE_RATE ? t : 1 - Math.exp(-Math.min(delta, 0.25) * lookRate));
    camera.lookAt(currentLook.current);

    // Still on its way to a station? (see ignoreClick)
    const moving = !!station && !reduced && (camera.position.distanceTo(goal) > 0.3 || currentLook.current.distanceTo(goalLook) > 0.5);
    if (travel.moving && !moving) travel.href = null;
    travel.moving = moving;
  });

  return null;
}
