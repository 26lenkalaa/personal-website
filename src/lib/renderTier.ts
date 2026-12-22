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

/**
 * Whether the visitor (or a test) asked for the live 3D room even on a machine
 * without a GPU, where they would otherwise get the pre-rendered still. Set by
 * `?room=3d` in the address, or by "room:3d" in localStorage or sessionStorage.
 * A `?room=3d` is remembered for the tab, since the first navigation drops it.
 */
export function force3DRoom(): boolean {
  // the address comes first and on its own: with storage blocked it must still work
  if (new URLSearchParams(window.location.search).get("room") === "3d") {
    remember3DRoom();
    return true;
  }
  try {
    return localStorage.getItem(FORCE_KEY) === "1" || sessionStorage.getItem(FORCE_KEY) === "1";
  } catch {
    return false; // storage blocked
  }
}

/** Remembers "load the 3D room anyway" for this tab, so a reload keeps it. */
export function remember3DRoom() {
  try {
    sessionStorage.setItem(FORCE_KEY, "1");
  } catch {
    // storage blocked: this visit still gets it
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

let support: "none" | "software" | "gpu" | null = null;
/** The browser's WebGL support, probed once and cached (browser only). */
export function getWebGLSupport() {
  return (support ??= probeWebGL());
}
