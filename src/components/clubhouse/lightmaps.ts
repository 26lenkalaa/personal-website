// Baked lighting for the room shell (see useLightmaps in Room.tsx).
// The bake stored light * SCALE (to fit 8 bits); three.js divides light maps
// by π on unlit materials, so undo both, then each surface gets its own
// exposure: the dark carpet needs more than the pale ceiling tiles, which
// should read darker than the floor, as in a real room lit from above.
const SCALE = 0.1492; // from the bake
const EXPOSURE = {
  "shell-floor": 2.0,
  "shell-ceiling": 1.2,
  "shell-wall-left": 3.3,
  "shell-wall-right": 2.67,
  "shell-wall-back-left": 3.2,
  "shell-wall-back-right": 1.57,
} as const;
export type LightmapName = keyof typeof EXPOSURE;
export const LIGHTMAPS = Object.keys(EXPOSURE) as LightmapName[];
export const lightmapIntensity = (name: LightmapName) => (Math.PI / SCALE) * EXPOSURE[name];
