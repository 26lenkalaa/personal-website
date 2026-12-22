// Art-direction presets for the room, chosen with ?look=<name> in the URL.
// Used while exploring visual directions side by side; "current" is the room
// as shipped, and every knob defaults to it.

export type Look = {
  /** renderer exposure feeding the tone mapping */
  exposure: number;
  /** the grade after tone mapping */
  saturation: number;
  contrast: number;
  brightness: number;
  vignette: number;
  /** multiplies the baked light on the walls, floor and ceiling */
  shell: number;
  /** multiplies the baked light on the props */
  props: number;
  /** multiplies the spotlights */
  spots: number;
  /** multiplies the ambient and hemisphere fill */
  fill: number;
  /** colour of the main overhead spot and of the warm pools */
  key: string;
  warm: string;
  /** the ceiling strips' brightness (1 = as shipped) */
  strips: number;
  /** background and fog colour, and the distance the fog starts and ends */
  sky: string;
  fog: [number, number];
  /** floor finish */
  floor: "carpet" | "polished";
  /** a tint laid over the carpet's texture */
  floorTint?: string;
  /** the walls' paint */
  wall?: string;
  /** light maps baked for this look (public/lightmaps/<bake>), instead of the shipped ones */
  bake?: "matchday";
  /** "acoustic": a dark seamless ceiling instead of office tiles */
  ceiling?: "acoustic";
  /** halo-lit motto letters */
  halo?: boolean;
  /** warm LED strips under each locker's shelf, washing down the slats */
  backlight?: boolean;
  /** a stylised pass over the whole frame */
  post?: "print";
};

const current: Look = {
  exposure: 1.45,
  saturation: -0.18,
  contrast: 0.05,
  brightness: 0,
  vignette: 0.6,
  shell: 1,
  props: 1,
  spots: 1,
  fill: 1,
  key: "#fff7ee",
  warm: "#ffe2b8",
  strips: 1,
  sky: "#070b1a",
  fog: [20, 40],
  floor: "carpet",
};

export const LOOKS: Record<string, Look> = {
  current,
  // Cinematic matchday night: the room lit mostly by its own practical lights,
  // deep falloff into the corners, warm pools on the kit, cool shadows and a
  // polished floor that picks up the lockers.
  matchday: {
    ...current,
    exposure: 1.6,
    saturation: -0.3,
    contrast: 0.12,
    vignette: 0.7,
    shell: 0.72,
    props: 0.88,
    spots: 1.45,
    fill: 0.5,
    key: "#ffe9cf",
    warm: "#ffcf96",
    strips: 0.55,
    sky: "#05070f",
    fog: [8, 26],
    floor: "polished",
    backlight: true,
    halo: true,
    bake: "matchday",
    ceiling: "acoustic",
  },
  // Morning at the training ground: high key, soft and neutral, like a
  // photograph of a real modern dressing room.
  daylight: {
    ...current,
    exposure: 1.6,
    saturation: -0.28,
    contrast: 0.02,
    brightness: 0.02,
    vignette: 0.35,
    shell: 1.25,
    props: 1.2,
    spots: 0.7,
    fill: 1.6,
    key: "#ffffff",
    warm: "#fff1de",
    strips: 1.1,
    sky: "#c9d2e0",
    fog: [14, 40],
    floor: "carpet",
    floorTint: "#5d6474",
    wall: "#e9e8e4",
  },
};

// A matchday programme: navy ink on cream stock, a fine halftone, gold as a spot colour.
LOOKS.programme = { ...current, exposure: 1.5, saturation: 0, contrast: 0.08, vignette: 0.3, post: "print" };

// The direction being developed on this branch; ?look=current shows the room as shipped.
const DEFAULT = "matchday";

function pick(): Look {
  if (typeof window === "undefined") return LOOKS[DEFAULT];
  const name = new URLSearchParams(window.location.search).get("look");
  return (name && LOOKS[name]) || LOOKS[DEFAULT];
}

/** The look for this page load. */
export const LOOK: Look = pick();
