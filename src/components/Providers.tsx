"use client";

import { MotionConfig } from "motion/react";
import type { ReactNode } from "react";

/** Site-wide settings for animations: follow the visitor's reduced-motion preference. */
export function Providers({ children }: { children: ReactNode }) {
  return <MotionConfig reducedMotion="user">{children}</MotionConfig>;
}
