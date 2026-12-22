"use client";

import { usePath } from "@/lib/usePath";
import { useFrame } from "@react-three/fiber";
import { useRef } from "react";
import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import { homeView, stationFor } from "@/content/stations";
import { prefersReducedMotion } from "./helpers";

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
// FocusCard: 380px wide + 32px margin, on screens 768px and up.
const CARD_PX = 380 + 32;

/** Glides the camera to whichever object the current page belongs to. */
export function CameraRig() {
  const pathname = usePath();
  const station = stationFor(pathname);
  const currentLook = useRef(new Vector3(...homeView.look));
  // the first frame cuts straight to the overview's framing, rather than zooming in from the Canvas's lens
  const started = useRef(false);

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
      const view = (size.width < 768 && "phoneView" in station && station.phoneView) || station.view;
      pos.set(...view.position);
      look.set(...view.look);
      // Turn the view a little so the object sits beside the card, not under it.
      // Only the look target moves: sliding the camera could push it into nearby objects.
      if (size.width >= 768 && !("centered" in station && station.centered)) {
        dir.subVectors(look, pos);
        const dist = dir.length();
        right.crossVectors(dir.normalize(), up).normalize();
        const shift = ((CARD_PX / 2) / (size.width / 2)) * dist * tanHalf * aspect;
        look.addScaledVector(right, shift);
      } else if (size.width < 768) {
        // On phones the card sits at the bottom, so lift the object into the top half.
        const drop = pos.distanceTo(look) * tanHalf * 0.35;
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

    // A broadcast camera never sits dead still: a slow, barely-there drift
    // (a few centimetres, out-of-phase waves so it never visibly repeats).
    // Much smaller in close-ups, where lettering has to stay steady.
    const reduced = prefersReducedMotion();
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
    // Reduced motion: cut straight to the spot instead of gliding.
    const t = reduced || snap ? 1 : 1 - Math.exp(-Math.min(delta, 0.05) * 1.9);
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
