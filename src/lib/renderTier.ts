// Whether the browser draws WebGL without a GPU (software rendering), decided
// once before the 3D room loads. Kept free of three.js so the loader can set it
// without pulling the 3D code into the first page load.
let software = false;

export function setSoftwareRenderer(value: boolean) {
  software = value;
}

export function isSoftwareRenderer() {
  return software;
}
