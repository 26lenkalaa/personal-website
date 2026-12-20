// Baked lighting for the room shell (see useLightmaps in Room.tsx).
// The bake stored light * SCALE (to fit 8 bits); three.js divides light maps
// by π on unlit materials, so undo both, then each surface gets its own
// exposure: the dark carpet needs more than the pale ceiling tiles, which
// should read darker than the floor, as in a real room lit from above.
const SCALE = 0.1492; // from the bake
const EXPOSURE = {
  "shell-floor": 2.0,
  "shell-ceiling": 1.6,
  "shell-wall-left": 2.15,
  "shell-wall-right": 1.74,
  "shell-wall-back-left": 2.08,
  "shell-wall-back-right": 1.02,
} as const;
// Each map is stored stretched to the full 8-bit range (see
// blender/smooth_lightmaps.py, which prints these factors), so dim surfaces
// keep smooth gradients instead of a few dozen levels; divided back out here.
const GAIN: Record<keyof typeof EXPOSURE, number> = {
  "shell-floor": 2.6757,
  "shell-ceiling": 1.5954,
  "shell-wall-left": 8.9783,
  "shell-wall-right": 8.6824,
  "shell-wall-back-left": 19.5304,
  "shell-wall-back-right": 6.0483,
};
export type LightmapName = keyof typeof EXPOSURE;
export const LIGHTMAPS = Object.keys(EXPOSURE) as LightmapName[];
export const lightmapIntensity = (name: LightmapName) => ((Math.PI / SCALE) * EXPOSURE[name]) / GAIN[name];
