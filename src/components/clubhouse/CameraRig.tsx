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
// The overview must show the room's full width at the depth of the nearest
// wide object: the tactics board's front corner (x ~4.65, z ~-0.5), which got
// cropped on narrower windows when the fit was measured further back. The sway
// slides the camera while it keeps looking at the same point, so things nearer
// than that point drift the other way on screen, by up to a quarter of the sway
// (camera at z 6.6-8.5, looking at z -2.8). Fitting that much extra means the
// pointer at either edge can't push the board or its RESUME sign out of view.
// a touch inside the walls, so the overview is the room, not its ceiling and empty floor
const FIT_HALF_WIDTH = 4.4 + SWAY * 0.25;
const FIT_DEPTH = -0.5;
const MAX_Z = 8.5; // stay inside the room (its front edge is at z = 9)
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

/** Glides the camera to whichever object the current page belongs to. */
export function CameraRig() {
  const pathname = usePath();
  const station = stationFor(pathname);
  const currentLook = useRef(new Vector3(...homeView.look));
  // The card's top edge on screen, re-measured a few times a second.
  const card = useRef({ at: -1, top: null as number | null });

  useFrame((state, delta) => {
    const camera = state.camera as PerspectiveCamera;
    const { pointer, size } = state;
    const aspect = size.width / size.height;
    const tanHalf = Math.tan(MathUtils.degToRad(camera.fov / 2));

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
      // Back up until the room's width fits the screen, whatever its shape.
      // On tall phone screens that would leave the room, so stay inside and
      // slowly pan across it instead.
      const dist = FIT_HALF_WIDTH / (tanHalf * aspect);
      const z = Math.min(Math.max(homeView.position[2], FIT_DEPTH + dist), MAX_Z);
      pos.set(homeView.position[0], homeView.position[1] + (z - homeView.position[2]) * 0.12, z);
      look.set(...homeView.look);
      // Tall phone screens: the header covers the top third and the bottom was
      // empty floor, so tilt up and let the room sit lower in the frame.
      if (aspect < 0.75) look.y += 0.55 * (0.75 - aspect) / 0.29;
      const visibleHalf = (z - FIT_DEPTH) * tanHalf * aspect;
      const pan = Math.max(0, FIT_HALF_WIDTH - visibleHalf);
      if (!prefersReducedMotion()) look.x += Math.sin(state.clock.elapsedTime * 0.15) * pan;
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
        pos.z = TUNNEL_FRONT + (pos.z - TUNNEL_FRONT) * lined;
      } else if (pos.z >= ROOM.BACK && inside) {
        // Heading out: back out along the corridor, still facing down it.
        pos.set(TUNNEL.x, cam.y, TUNNEL_FRONT - 0.4);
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
    const t = reduced ? 1 : 1 - Math.exp(-Math.min(delta, 0.25) * 1.9);
    camera.position.lerp(pos, t);
    currentLook.current.lerp(look, t);
    camera.lookAt(currentLook.current);
  });

  return null;
}
