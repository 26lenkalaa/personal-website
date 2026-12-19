"use client";

import { useFrame } from "@react-three/fiber";
import { usePathname } from "next/navigation";
import { useRef } from "react";
import { Vector3 } from "three";
import { homeView, stationFor } from "@/content/stations";

const pos = new Vector3();
const look = new Vector3();
const dir = new Vector3();
const right = new Vector3();
const up = new Vector3(0, 1, 0);

/** Eases the camera to whichever object the current page belongs to. */
export function CameraRig() {
  const pathname = usePathname();
  const station = stationFor(pathname);
  const view = station?.view ?? homeView;
  const currentLook = useRef(new Vector3(...homeView.look));

  useFrame((state, delta) => {
    const { camera, pointer, size } = state;
    pos.set(...view.position);
    look.set(...view.look);

    // On wide screens the panel covers the right side, so slide the view
    // right a little to keep the object in the visible left part.
    if (station && size.width >= 768) {
      dir.subVectors(look, pos);
      const dist = dir.length();
      right.crossVectors(dir.normalize(), up).normalize();
      // Match Panel's width (min(560px, 44vw) + 16px margin): shift by half of it, in world units.
      const panelPx = Math.min(560, size.width * 0.44) + 16;
      const fov = "fov" in camera ? (camera.fov as number) : 50;
      const halfWidth = dist * Math.tan(((fov / 2) * Math.PI) / 180) * (size.width / size.height);
      const shift = (panelPx / size.width) * halfWidth;
      pos.addScaledVector(right, shift);
      look.addScaledVector(right, shift);
    }

    // Tall (phone) screens see less of the room's width, so back up for the overview.
    const aspect = size.width / size.height;
    if (!station && aspect < 1) {
      pos.z += 7 * (1 - aspect);
      pos.y += 1.2 * (1 - aspect);
    }

    // A little parallax from the mouse: more in the overview, less up close.
    const sway = station ? 0.08 : 0.5;
    pos.x += pointer.x * sway;
    pos.y += pointer.y * sway * 0.4;

    const t = 1 - Math.exp(-delta * 2.6);
    camera.position.lerp(pos, t);
    currentLook.current.lerp(look, t);
    camera.lookAt(currentLook.current);
  });

  return null;
}
