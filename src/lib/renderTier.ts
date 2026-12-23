// Whether the browser draws WebGL without a GPU (software rendering), decided
// once before the 3D room loads. Kept free of three.js so the loader can set it
// without pulling the 3D code into the first page load.
let software = false;

let cpuCanvases = false;

export function setSoftwareRenderer(value: boolean) {
  software = value;
  if (value && !cpuCanvases && typeof HTMLCanvasElement !== "undefined") {
    // Without a GPU, Chrome still "accelerates" 2D canvases on its software GPU,
    // in the same process that runs WebGL. The room paints dozens of canvases
    // as it builds (carpet, lettering, crests, prints), and WebGL then sat
    // behind all of it: one call waited ~12 s. Painted on the CPU instead (the
    // willReadFrequently hint), they're quick and WebGL starts at once.
    cpuCanvases = true;
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, options?: unknown) {
      const opts = type === "2d" ? { ...(options as object | undefined), willReadFrequently: true } : options;
      return getContext.call(this, type as "2d", opts as CanvasRenderingContext2DSettings);
    } as typeof getContext;
  }
}

export function isSoftwareRenderer() {
  return software;
}

const FORCE_KEY = "room:3d";

// Where the choice is kept: localStorage, so it holds for other tabs and later
// visits; sessionStorage too, so this tab keeps it where localStorage is
// blocked or full. Each in its own try: either can throw (privacy settings,
// sandboxed frames).
const stores = [() => localStorage, () => sessionStorage];

// The choice, read once per page load (and updated by remember/forget below).
let wanted: boolean | null = null;

/**
 * Whether the visitor (or a test) asked for the live 3D room even on a machine
 * without a GPU, where they would otherwise get the pre-rendered still. Set by
 * `?room=3d` in the address, or by "room:3d" in localStorage or sessionStorage.
 * A `?room=3d` is remembered (see remember3DRoom), since the first navigation drops it.
 */
export function force3DRoom(): boolean {
  if (wanted !== null) return wanted;
  // the address comes first and on its own: with storage blocked it must still work
  if (new URLSearchParams(window.location.search).get("room") === "3d") {
    remember3DRoom();
    return true;
  }
  wanted = stores.some((store) => {
    try {
      return store().getItem(FORCE_KEY) === "1";
    } catch {
      return false; // storage blocked
    }
  });
  return wanted;
}

/**
 * Remembers "load the live 3D room" for later visits and other tabs, so a deep
 * link opened in a new tab doesn't fall back to the still.
 */
export function remember3DRoom() {
  wanted = true;
  for (const store of stores) {
    try {
      store().setItem(FORCE_KEY, "1");
    } catch {
      // storage blocked: this visit still gets it
    }
  }
}

/** Forgets it: back to the quick still on this device, from now on. */
export function forget3DRoom() {
  wanted = false;
  for (const store of stores) {
    try {
      store().removeItem(FORCE_KEY);
    } catch {
      // storage blocked: nothing was kept
    }
  }
}

/** "none" if the browser can't draw 3D; "software" if it draws it without a GPU. */
function probeWebGL(): "none" | "software" | "gpu" {
  try {
    const gl = document.createElement("canvas").getContext("webgl2") ?? document.createElement("canvas").getContext("webgl");
    if (!gl) return "none";
    const info = gl.getExtension("WEBGL_debug_renderer_info");
    const renderer = String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension("WEBGL_lose_context")?.loseContext(); // free the probe's context
    return /swiftshader|llvmpipe|softpipe|software|basic render/i.test(renderer) ? "software" : "gpu";
  } catch {
    return "none";
  }
}

// Some browsers hide which renderer they use: WebKit on a GPU-less Linux
// machine (as on CI) names no software renderer, so the room was drawn there
// at full quality and twice the resolution, all on the CPU. "room:gl" =
// "software" in localStorage (or ?gl=software in the address) treats this
// browser as GPU-less anyway: the test runs set it for that WebKit, and it
// previews the no-GPU room on any machine.
function softwareAsked() {
  if (new URLSearchParams(window.location.search).get("gl") === "software") return true;
  try {
    return localStorage.getItem("room:gl") === "software";
  } catch {
    return false; // storage blocked
  }
}

let support: "none" | "software" | "gpu" | null = null;
/** The browser's WebGL support, probed once and cached (browser only). */
export function getWebGLSupport() {
  if (support === null) {
    const probe = probeWebGL();
    support = probe === "gpu" && softwareAsked() ? "software" : probe;
  }
  return support;
}
