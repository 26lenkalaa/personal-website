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
