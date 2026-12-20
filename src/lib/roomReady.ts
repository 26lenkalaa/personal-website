"use client";

import { useSyncExternalStore } from "react";

/**
 * A tiny shared flag for "the 3D room has drawn its first frame", so things
 * outside the canvas (the loader, the team sheet) can wait for it.
 */
let ready = false;
const listeners = new Set<() => void>();

export function markRoomReady() {
  if (ready) return;
  ready = true;
  listeners.forEach((l) => l());
}

/** Called when the room unmounts (e.g. visiting the simple view), so the loader shows again. */
export function resetRoomReady() {
  if (!ready) return;
  ready = false;
  listeners.forEach((l) => l());
}

function subscribe(onChange: () => void) {
  listeners.add(onChange);
  return () => listeners.delete(onChange);
}

export function useRoomReady() {
  return useSyncExternalStore(
    subscribe,
    () => ready,
    () => false,
  );
}
