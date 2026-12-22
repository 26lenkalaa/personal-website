"use client";

import { useMemo } from "react";
import { BlendFunction, Effect } from "postprocessing";
import { Uniform } from "three";

// White balance towards a warm, golden evening: blue pulled down and red
// nudged up across the frame, with a little extra gold in the highlights so
// lit areas glow. Whites stay white enough to read as white.
const fragment = /* glsl */ `
uniform float warmth;

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = inputColor.rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec3 balance = mix(vec3(1.0), vec3(1.06, 1.0, 0.84), warmth);
  c *= balance;
  // golden highlights
  c += vec3(0.05, 0.03, -0.02) * warmth * smoothstep(0.45, 1.0, l);
  outputColor = vec4(max(c, 0.0), inputColor.a);
}
`;

class WarmthEffectImpl extends Effect {
  constructor(warmth: number) {
    super("WarmthEffect", fragment, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform>([["warmth", new Uniform(warmth)]]),
    });
  }
}

export function WarmthEffect({ warmth }: { warmth: number }) {
  const effect = useMemo(() => new WarmthEffectImpl(warmth), [warmth]);
  return <primitive object={effect} dispose={null} />;
}
