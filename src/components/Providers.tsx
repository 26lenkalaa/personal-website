"use client";

import { domAnimation, LazyMotion, MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/**
 * Site-wide settings for animations: follow the visitor's reduced-motion
 * preference, and load only the animation features the site uses (fades,
 * slides, springs and exits) instead of the whole library. `strict` makes a
 * stray full `motion.*` component an error, so the bundle stays small.
 */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">{children}</MotionConfig>
    </LazyMotion>
  );
}
