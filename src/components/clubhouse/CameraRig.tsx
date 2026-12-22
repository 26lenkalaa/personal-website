"use client";

import { usePath } from "@/lib/usePath";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import { homeView, stationFor } from "@/content/stations";
import { prefersReducedMotion } from "./helpers";
import { ROOM, TUNNEL } from "./Room";

const pos = new Vector3();
const look = new Vector3();
const dir = new Vector3();
const right = new Vector3();
const up = new Vector3(0, 1, 0);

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
// FocusCard): the object is lifted into the middle of the space between the
// Back button and the card's top edge, measured from the page, since cards
// differ in height (Contact's is short, Resume's long) and grow when opened.
const BACK_BUTTON_PX = { phone: 60, tall: 72 };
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

/** Glides the camera to whichever object the current page belongs to. */
export function CameraRig() {
  const pathname = usePath();
  const station = stationFor(pathname);
  const currentLook = useRef(new Vector3(...homeView.look));
  // the first frame cuts straight to the overview's framing, rather than zooming in from the Canvas's lens
  const started = useRef(false);
  // The card's top edge on screen, re-measured a few times a second.
  const card = useRef({ at: -1, top: null as number | null });

  useFrame((state, delta) => {
    const camera = state.camera as PerspectiveCamera;
    const { pointer, size } = state;
    const aspect = size.width / size.height;
    const tanHalf = Math.tan(MathUtils.degToRad(camera.fov / 2));

    // the lens: the close-ups' own, unless the overview below zooms in
    let fov = STATION_FOV;
    let snap = false;
    const first = !started.current;
    started.current = true;
    if (station) {
      // Same test as FocusCard's layout: phones, and any screen taller than wide.
      const phone = size.width < 768;
      const cardBelow = phone || size.height >= size.width;
      const view =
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
        const shift = ((CARD_PX / 2) / (size.width / 2)) * dist * tanHalf * aspect * k;
        look.addScaledVector(right, shift);
      } else {
        // The card sits at the bottom, so lift the object into the space above
        // it: lower the camera (and its target) until the target sits midway
        // between the Back button and the card.
        const now = state.clock.elapsedTime;
        if (now - card.current.at > 0.25) {
          const el = document.querySelector("[data-focus-card]");
          card.current = { at: now, top: el ? el.getBoundingClientRect().top : null };
        }
        const top = phone ? BACK_BUTTON_PX.phone : BACK_BUTTON_PX.tall;
        const bottom = Math.max((card.current.top ?? size.height * 0.55) - 16, top + 120);
        const above = 1 - (top + bottom) / size.height; // the midpoint, -1 (bottom) to 1 (top)
        const drop = Math.max(0, above) * pos.distanceTo(look) * tanHalf;
        pos.y -= drop;
        look.y -= drop;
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

    // In and out of the tunnel along its corridor (see TUNNEL_FRONT). Reduced
    // motion cuts straight to the spot, so there's no path to plan.
    const reduced = prefersReducedMotion();
    const cam = camera.position;
    if (!reduced) {
      const off = Math.abs(cam.x - TUNNEL.x);
      const inside = cam.z < INSIDE && off < TUNNEL.width * 0.75;
      if (pos.z < ROOM.BACK && !inside) {
        // Heading in: aim at the corridor's axis, and only let the target slide
        // down it as the camera lines up with the opening (smoothly, so the
        // move never stops and starts). Already facing down the corridor.
        // (Simulated from every spot: the camera crosses the opening within
        // 0.2 m of its middle, clear of both walls.)
        const lined = 1 - MathUtils.smoothstep(off, 0.25, 1.3);
        pos.x = TUNNEL.x;
        pos.z = TUNNEL_FRONT + (Math.max(pos.z, MOUTH) - TUNNEL_FRONT) * lined;
      } else if (pos.z < ROOM.BACK) {
        // In the corridor: walk on down it (see MOUTH).
        pos.z = Math.max(pos.z, cam.z - WALK_LEAD);
      } else if (inside) {
        // Heading out: back out along the corridor, still facing down it.
        pos.set(TUNNEL.x, cam.y, Math.min(TUNNEL_FRONT - 0.4, cam.z + BACK_LEAD));
        look.set(TUNNEL.x, cam.y - 0.15, cam.z - 4.5);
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
    const t = reduced || snap ? 1 : 1 - Math.exp(-Math.min(delta, 0.25) * 1.9);
    camera.position.lerp(pos, t);
    // the lens zooms along with the move
    if (Math.abs(camera.fov - fov) > 1e-3) {
      camera.fov += (fov - camera.fov) * t;
      camera.updateProjectionMatrix();
    }
    currentLook.current.lerp(look, t);
    camera.lookAt(currentLook.current);
  });

  return null;
}
