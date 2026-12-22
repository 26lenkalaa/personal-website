import { LOOK } from "./looks";
// Baked lighting for the room shell (see useLightmaps in Room.tsx).
// The bake stored light * SCALE (to fit 8 bits); three.js divides light maps
// by π on unlit materials, so undo both, then each surface gets its own
// exposure: the dark carpet needs more than the pale ceiling tiles, which
// should read darker than the floor, as in a real room lit from above.
// Looks with their own bake (LOOK.bake) bring their own scale and gains.
const BAKES: Record<string, { scale: number; gain: Partial<Record<string, number>> }> = {
  // LOOK=matchday blender/bake_room.py (PROPS=1), smoothed into public/lightmaps/matchday.
  // Each is smooth_lightmaps.py's stretch, scaled so the surface's light before its
  // ambient occlusion matches the previous bake's level: the AO only darkens (contact,
  // cavities, corners), and the room stays as bright. The ceiling sits ~11% under its
  // match: without the old bake's spot streak it lit evenly, and a touch lower keeps
  // it receding above the lit room.
  matchday: {
    scale: 0.27843,
    gain: {
      "shell-floor": 0.99,
      "shell-ceiling": 3.0526,
      "shell-wall-left": 1.8956,
      "shell-wall-right": 1.8785,
      "shell-wall-back-left": 11.3813,
      "shell-wall-back-right": 1.2274,
    },
  },
};
const BAKE = LOOK.bake ? BAKES[LOOK.bake] : undefined;
/** Where this look's light maps live. */
export const LIGHTMAP_DIR = BAKE ? `/lightmaps/${LOOK.bake}` : "/lightmaps";
const SCALE = BAKE?.scale ?? 0.1492; // from the bake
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
export const lightmapIntensity = (name: LightmapName) => (((Math.PI / SCALE) * EXPOSURE[name]) / (BAKE?.gain[name] ?? GAIN[name])) * LOOK.shell;

// Baked light for the props (blender/bake_room.py with PROPS=1 and
// FIXED_SCALE=SCALE, so the maps share the shell's units), one map per model
// instance in public/lightmaps/props. A group draws with baked light only once
// it's listed here; until then it keeps live lighting (and the scene export
// for the bake sees it that way).
export const BAKED_PROPS = new Set<string>(["locker-0", "locker-1", "locker-2", "locker-3", "locker-4", "locker-ends", "bench", "cabinet", "whiteboard", "tunnel"]);
const PROP_EXPOSURE = 1.15;
export const PROP_LIGHT = (Math.PI / SCALE) * PROP_EXPOSURE * LOOK.props;
