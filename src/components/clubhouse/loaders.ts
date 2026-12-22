// Loading the room's files reliably. A first visit can hit a dropped request
// (a flaky connection, or a deploy swapping files mid-visit); one failed
// download used to take down the whole room. Every model and light map now
// retries, and what still fails falls back instead of throwing.
import { useLoader } from "@react-three/fiber";
import { DataTexture, Loader, NoColorSpace, RepeatWrapping, SRGBColorSpace, type Texture, TextureLoader } from "three";
import { type GLTF, GLTFLoader, MeshoptDecoder } from "three-stdlib";

const ATTEMPTS = 4; // the first try and three retries, about 3 s in all
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
// a fresh URL for each retry, so a cached failure is never reused
const retryUrl = (url: string, n: number) => (n === 0 ? url : `${url}${url.includes("?") ? "&" : "?"}retry=${n}`);

async function withRetries<T>(url: string, load: (url: string) => Promise<T>): Promise<T> {
  let lastError: unknown;
  for (let n = 0; n < ATTEMPTS; n++) {
    try {
      return await load(retryUrl(url, n));
    } catch (error) {
      lastError = error;
      if (n < ATTEMPTS - 1) await wait(400 * 2 ** n);
    }
  }
  throw lastError;
}

/** The glTF loader the room uses (meshopt-compressed models), with retries. */
export class ReliableGLTFLoader extends GLTFLoader {
  constructor() {
    super();
    this.setMeshoptDecoder(typeof MeshoptDecoder === "function" ? MeshoptDecoder() : MeshoptDecoder);
  }
  load(url: string, onLoad: (gltf: GLTF) => void, onProgress?: (event: ProgressEvent) => void, onError?: (event: ErrorEvent) => void) {
    withRetries(url, (u) => new Promise<GLTF>((resolve, reject) => super.load(u, resolve, onProgress, reject))).then(onLoad, onError);
  }
}

/** A model from /public, loaded once and shared; see useModel for a per-use copy. */
export function useGLB(url: string) {
  return useLoader(ReliableGLTFLoader, url);
}
useGLB.preload = (url: string) => useLoader.preload(ReliableGLTFLoader, url);

/**
 * Light maps, with retries. One that still won't load becomes an even,
 * mid-bright light map, so its surface is lit flatly instead of the room
 * failing to draw.
 */
export class LightmapLoader extends Loader<Texture> {
  private images = new TextureLoader(this.manager);
  load(url: string, onLoad: (texture: Texture) => void, onProgress?: (event: ProgressEvent) => void) {
    withRetries(url, (u) => new Promise<Texture>((resolve, reject) => this.images.load(u, resolve, onProgress, reject))).then((texture) => {
      texture.flipY = false; // baked in Blender's UV space, like a glTF texture
      texture.colorSpace = SRGBColorSpace;
      texture.needsUpdate = true;
      onLoad(texture);
    }, () => {
      console.warn(`Couldn't load ${url}; lighting that surface evenly instead.`);
      const flat = new DataTexture(new Uint8Array([200, 200, 200, 255]), 1, 1);
      flat.colorSpace = SRGBColorSpace;
      flat.needsUpdate = true;
      onLoad(flat);
    });
  }
}

/** A prop's baked light map: like LightmapLoader, on the model's second UV layout (uv1, "UVLight"). */
export class PropLightmapLoader extends LightmapLoader {
  load(url: string, onLoad: (texture: Texture) => void, onProgress?: (event: ProgressEvent) => void) {
    super.load(url, (texture) => {
      texture.channel = 1;
      onLoad(texture);
    }, onProgress);
  }
}

/**
 * The photographic surface maps in /public/textures (wood, fabric, leather,
 * plaster, carpet), with retries. Colour maps ("-color", "-detail") are sRGB;
 * relief ("-normal") and shine ("-rough") maps are data. One that still won't
 * load becomes a neutral 1x1 map (white, flat or fully rough), so its surface
 * simply looks plainer instead of the room failing to draw.
 */
export class SurfaceLoader extends Loader<Texture> {
  private images = new TextureLoader(this.manager);
  load(url: string, onLoad: (texture: Texture) => void, onProgress?: (event: ProgressEvent) => void) {
    const colour = /-(color|detail)\.webp/.test(url);
    const finish = (texture: Texture) => {
      texture.flipY = false; // glTF UV convention, like every model's own maps
      texture.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
      texture.wrapS = texture.wrapT = RepeatWrapping;
      texture.anisotropy = 8;
      texture.needsUpdate = true;
      onLoad(texture);
    };
    withRetries(url, (u) => new Promise<Texture>((resolve, reject) => this.images.load(u, resolve, onProgress, reject))).then(finish, () => {
      console.warn(`Couldn't load ${url}; drawing that surface plainer instead.`);
      const neutral = /-normal\.webp/.test(url) ? [128, 128, 255, 255] : [255, 255, 255, 255];
      finish(new DataTexture(new Uint8Array(neutral), 1, 1));
    });
  }
}

