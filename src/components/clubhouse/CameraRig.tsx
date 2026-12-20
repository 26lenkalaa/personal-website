"use client";

import { useFrame } from "@react-three/fiber";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { MathUtils, Vector3, type PerspectiveCamera } from "three";
import { homeView, stationFor } from "@/content/stations";

const pos = new Vector3();
const look = new Vector3();
const dir = new Vector3();
const right = new Vector3();
const up = new Vector3(0, 1, 0);

// The overview must show the room's full width at roughly the depth where the
// side objects stand.
const FIT_HALF_WIDTH = 6.3;
const FIT_DEPTH = -2.0;
const MAX_Z = 11.5; // stay inside the room (its front edge is at z = 12)
// FocusCard: 380px wide + 32px margin, on screens 768px and up.
const CARD_PX = 380 + 32;

/** Glides the camera to whichever object the current page belongs to. */
export function CameraRig() {
  const pathname = usePathname();
  const station = stationFor(pathname);
  const currentLook = useRef(new Vector3(...homeView.look));

  useFrame((state, delta) => {
    const camera = state.camera as PerspectiveCamera;
    const { pointer, size } = state;
    const aspect = size.width / size.height;
    const tanHalf = Math.tan(MathUtils.degToRad(camera.fov / 2));

    if (station) {
      pos.set(...station.view.position);
      look.set(...station.view.look);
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
      // Back up until the room's width fits the screen, whatever its shape.
      // On tall phone screens that would leave the room, so stay inside and
      // slowly pan across it instead.
      const dist = FIT_HALF_WIDTH / (tanHalf * aspect);
      const z = Math.min(Math.max(homeView.position[2], FIT_DEPTH + dist), MAX_Z);
      pos.set(homeView.position[0], homeView.position[1] + (z - homeView.position[2]) * 0.12, z);
      look.set(...homeView.look);
      const visibleHalf = (z - FIT_DEPTH) * tanHalf * aspect;
      const pan = Math.max(0, FIT_HALF_WIDTH - visibleHalf);
      look.x += Math.sin(state.clock.elapsedTime * 0.25) * pan;
    }

    // Gentle parallax from the mouse: more in the overview, less up close.
    const sway = station ? 0.06 : 0.4;
    pos.x += pointer.x * sway;
    pos.y += pointer.y * sway * 0.4;

    // Ease with a little more patience than linear, so moves feel like a dolly.
    const t = 1 - Math.exp(-Math.min(delta, 0.05) * 2.4);
    camera.position.lerp(pos, t);
    currentLook.current.lerp(look, t);
    camera.lookAt(currentLook.current);
  });

  return null;
}
