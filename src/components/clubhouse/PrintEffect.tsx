"use client";

import { forwardRef, useMemo } from "react";
import { BlendFunction, Effect } from "postprocessing";
import { Color, Uniform } from "three";

// A matchday-programme print: the frame is re-inked as navy on cream paper,
// with a fine halftone in the mid-tones, a little paper grain and gold kept
// as a spot colour. Exploratory look (?look=programme).
const fragment = /* glsl */ `
uniform vec3 ink;
uniform vec3 paper;
uniform vec3 spot;
uniform float cell;

float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

void mainImage(const in vec4 inputColor, const in vec2 uv, out vec4 outputColor) {
  vec3 c = clamp(inputColor.rgb, 0.0, 1.0);
  float l = luma(c);
  // halftone: rotated dot screen, dot size from darkness
  vec2 px = uv * resolution;
  float a = 0.785398;
  mat2 r = mat2(cos(a), -sin(a), sin(a), cos(a));
  vec2 g = r * px / cell;
  vec2 f = fract(g) - 0.5;
  float dark = 1.0 - l;
  float radius = sqrt(clamp(dark, 0.0, 1.0)) * 0.62;
  float dot_ = 1.0 - smoothstep(radius - 0.08, radius + 0.08, length(f));
  // solid ink in deep shadow and clean paper in highlights; the screen only in between
  float tone = mix(dot_, dark, smoothstep(0.75, 0.95, dark));
  tone = mix(tone, 0.0, smoothstep(0.82, 0.95, l));
  // keep detail: blend the continuous tone back in
  tone = mix(tone, dark, 0.55);
  vec3 col = mix(paper, ink, tone);
  // gold stays a spot colour
  float gold = smoothstep(0.12, 0.3, c.r - c.b) * smoothstep(0.25, 0.5, l);
  col = mix(col, spot * (0.55 + 0.6 * l), gold * 0.85);
  // paper fibre
  col *= 0.97 + 0.03 * hash(floor(px * 0.5));
  outputColor = vec4(col, inputColor.a);
}
`;

class PrintEffectImpl extends Effect {
  constructor() {
    super("PrintEffect", fragment, {
      blendFunction: BlendFunction.NORMAL,
      uniforms: new Map<string, Uniform>([
        ["ink", new Uniform(new Color("#142257"))],
        ["paper", new Uniform(new Color("#efe9dc"))],
        ["spot", new Uniform(new Color("#c9a24a"))],
        ["cell", new Uniform(4.0)],
      ]),
    });
  }
}

export const PrintEffect = forwardRef<PrintEffectImpl>(function PrintEffect(_, ref) {
  const effect = useMemo(() => new PrintEffectImpl(), []);
  return <primitive ref={ref} object={effect} dispose={null} />;
});
