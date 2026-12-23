"use client";

import { usePath } from "@/lib/usePath";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import { homeView, stationFor, type View } from "@/content/stations";
import { prefersReducedMotion } from "./helpers";
import { ROOM, TUNNEL } from "./Room";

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
// how far ahead the overview looks: about the lockers, so the sway pivots on them
const LOOK_DISTANCE = 11;
// FocusCard: 380px wide + 32px margin, beside the object on landscape screens 768px and up.
const CARD_PX = 380 + 32;
// Phones and portrait tablets have the card along the bottom instead (see
// FocusCard): the object is framed in the space between the Back button and
// the card's top edge, measured from the page, since cards differ in height
// (Contact's is short, Resume's long) and grow when opened.
const BACK_BUTTON_PX = { phone: 60, tall: 72 };
// how much of that space a station's subject may fill (the rest is a margin)
const FILL = 0.9;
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

/** Glides the camera to whichever object the current page belongs to. */
export function CameraRig() {
  const pathname = usePath();
  const station = stationFor(pathname);
  const currentLook = useRef(new Vector3(...homeView.look));
  // the first frame cuts straight to the overview's framing, rather than zooming in from the Canvas's lens
  const started = useRef(false);
  // The card's top edge on screen, re-measured a few times a second.
  const card = useRef({ at: -1, top: null as number | null });
  // How far the picture is shifted up (px), eased: with the card below, the
  // lens is shifted rather than the camera lowered, so the subject sits in the
  // space above the card and the camera keeps its height.
  const shift = useRef(0);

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
    if (station) {
      // Same test as FocusCard's layout: phones, and any screen taller than wide.
      const phone = size.width < 768;
      const cardBelow = phone || size.height >= size.width;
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
        const shiftBy = ((CARD_PX / 2) / (size.width / 2)) * dist * tanHalf * aspect * k;
        look.addScaledVector(right, shiftBy);
      } else {
        // The card sits at the bottom, so the subject goes in the space above
        // it, between the Back button and the card's top edge.
        const now = state.clock.elapsedTime;
        if (now - card.current.at > 0.25) {
          const el = document.querySelector("[data-focus-card]");
          card.current = { at: now, top: el ? el.getBoundingClientRect().top : null };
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
      const tanV = Math.min(Math.tan(half) / aspect, MAX_TAN);
      fov = MathUtils.radToDeg(2 * Math.atan(tanV));
      // Tall screens can't fit it even at the widest lens: slowly pan across instead.
      const pan = Math.max(0, half - Math.atan(tanV * aspect));
      let yaw = (toLeft + toRight) / 2;
      if (!prefersReducedMotion()) yaw += Math.sin(state.clock.elapsedTime * 0.15) * pan;
      // Tilt so the BLOG sign's top lands where it should on screen.
      const fx = Math.sin(yaw);
      const fz = -Math.cos(yaw);
      const depth = (AIM.x - pos.x) * fx + (AIM.z - pos.z) * fz;
      const top = Math.max(size.width >= 768 ? HEADER_PX : 0, size.height * aimFraction(aspect));
      const pitch = Math.atan2(AIM.y - pos.y, depth) - Math.atan((1 - (2 * top) / size.height) * tanV);
      const ahead = Math.cos(pitch) * LOOK_DISTANCE;
      look.set(pos.x + fx * ahead, pos.y + Math.sin(pitch) * LOOK_DISTANCE, pos.z + fz * ahead);
      snap = first;
    }
    goal.copy(pos);
    goalLook.copy(look);

    // In and out of the tunnel along its corridor (see TUNNEL_FRONT). Reduced
    // motion cuts straight to the spot, so there's no path to plan.
    const reduced = prefersReducedMotion();
    const cam = camera.position;
    let lookRate = MOVE_RATE;
    if (!reduced) {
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

    // A hint of parallax from the mouse, just enough to feel alive.
    const sway = reduced ? 0 : station ? 0.015 : SWAY;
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
    currentLook.current.lerp(look, lookRate === MOVE_RATE ? t : 1 - Math.exp(-Math.min(delta, 0.25) * lookRate));
    camera.lookAt(currentLook.current);

    // Still on its way to a station? (see ignoreClick)
    const moving = !!station && !reduced && (camera.position.distanceTo(goal) > 0.3 || currentLook.current.distanceTo(goalLook) > 0.5);
    if (travel.moving && !moving) travel.href = null;
    travel.moving = moving;
  });

  return null;
}
