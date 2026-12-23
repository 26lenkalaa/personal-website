"use client";

import { useThree } from "@react-three/fiber";
import { Component, type ReactNode, Suspense, useEffect } from "react";
import { useRoomReady } from "@/lib/roomReady";
import { HoldReveal } from "./loaders";

class SkipOnError extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: Error) {
    console.warn("Part of the room couldn't load and is left out:", error.message);
  }
  render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}

/**
 * Wraps one object in the room: it appears once its model has loaded, and if
 * its model can't load at all (even after retries) only that object is left
 * out (or `fallback`, a simple stand-in, stays), instead of the whole room
 * failing. The room waits for it before it's revealed (HoldReveal).
 */
export function Optional({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  return (
    <SkipOnError fallback={fallback}>
      <Suspense
        fallback={
          <>
            <HoldReveal />
            {fallback}
          </>
        }
      >
        {children}
      </Suspense>
    </SkipOnError>
  );
}

/**
 * Mounts its children (and so starts their downloads) only once the room has
 * been revealed: for small details that needn't hold the first view up, which
 * then appear a moment after it. Inside an Optional, which leaves them out if
 * they can't load.
 */
export function Later({ children }: { children: ReactNode }) {
  return useRoomReady() ? (
    <>
      {children}
      <CastShadows />
    </>
  ) : null;
}

/**
 * Shadows are drawn only for a few seconds after each page change (see
 * ShadowManager in Scene.tsx); this draws them once more when a late object
 * arrives (it mounts with the object, once its model has loaded).
 */
function CastShadows() {
  const get = useThree((s) => s.get);
  useEffect(() => {
    get().gl.shadowMap.needsUpdate = true;
  }, [get]);
  return null;
}
