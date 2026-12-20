"use client";

import { Component, type ReactNode, Suspense } from "react";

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
 * failing.
 */
export function Optional({ children, fallback = null }: { children: ReactNode; fallback?: ReactNode }) {
  return (
    <SkipOnError fallback={fallback}>
      <Suspense fallback={fallback}>{children}</Suspense>
    </SkipOnError>
  );
}
