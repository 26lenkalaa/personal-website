// Loading the room's files reliably. A first visit can hit a dropped request
// (a flaky connection, or a deploy swapping files mid-visit); one failed
// download used to take down the whole room. Every model and light map now
// retries, and what still fails falls back instead of throwing.
import { useLoader } from "@react-three/fiber";
import { useEffect } from "react";
import {
  BufferAttribute,
  type BufferGeometry,
  DataTexture,
  Loader,
  LoaderUtils,
  type Mesh,
  NoColorSpace,
  type Object3D,
  RepeatWrapping,
  SRGBColorSpace,
  Texture,
  Vector3,
} from "three";
import { type GLTF, GLTFLoader, MeshoptDecoder } from "three-stdlib";

const ATTEMPTS = 4; // the first try and three retries, about 3 s in all
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
// a fresh URL for each retry, so a cached failure is never reused
const retryUrl = (url: string, n: number) => (n === 0 ? url : `${url}${url.includes("?") ? "&" : "?"}retry=${n}`);

// How many of the room's files are still downloading, and when that last
// changed, so the room is revealed once everything it shows has arrived (see
// whenLoaded) instead of objects popping in after the loader has gone.
let inFlight = 0;
// objects still waiting for their model (see HoldReveal), and how many have come in
let held = 0;
let arrived = 0;
let lastChange = 0;
const changed = () => (lastChange = performance.now());

/**
 * Rendered in an Optional object's loading fallback: until the object itself
 * is in the scene (its fallback unmounts), the room isn't revealed.
 */
export function HoldReveal() {
  useEffect(() => {
    held++;
    changed();
    return () => {
      held--;
      arrived++;
      changed();
    };
  }, []);
  return null;
}

/** How many objects have come into the scene so far (for building their shaders early). */
export const arrivals = () => arrived;

async function withRetries<T>(url: string, load: (url: string) => Promise<T>): Promise<T> {
  inFlight++;
  changed();
  let lastError: unknown;
  try {
    for (let n = 0; n < ATTEMPTS; n++) {
      try {
        return await load(retryUrl(url, n));
      } catch (error) {
        lastError = error;
        if (n < ATTEMPTS - 1) await wait(400 * 2 ** n);
      }
    }
    throw lastError;
  } finally {
    inFlight--;
    changed();
  }
}

/**
 * Resolves once none of the room's files (models, light maps, surface maps)
 * has been downloading, and every object has been drawn in, for a moment (a
 * short quiet spell, not one empty instant, in case one thing starts
 * another). Gives up waiting after `limit` ms, so one stuck download can't
 * hold the room back.
 */
export function whenLoaded(quiet = 60, limit = 30_000): Promise<void> {
  const start = performance.now();
  return new Promise((resolve) => {
    const check = () => {
      const now = performance.now();
      if ((inFlight === 0 && held === 0 && now - lastChange >= quiet) || now - start >= limit) resolve();
      else setTimeout(check, 20);
    };
    check();
  });
}

/**
 * The models store their vertices as 16-bit integers (KHR_mesh_quantization,
 * see scripts/optimize-models.mjs), about a third smaller to download than
 * Blender's 32-bit floats. Each part's offset and scale sit on its node, as the
 * extension intends, and are recorded in its extras (`dequantize`); this puts
 * them back into the vertices, and every packed attribute back into plain
 * floats, so the room's code sees each model exactly as Blender exported it
 * (node transforms, names and floats), to within the stored precision.
 */
function unpack(scene: Object3D) {
  const done = new WeakSet<BufferGeometry>();
  const offset = new Vector3();
  scene.traverse((o) => {
    const q = o.userData.dequantize as [number, number, number, number] | undefined;
    if (!q) return;
    delete o.userData.dequantize;
    const [ox, oy, oz, s] = q;
    // the node's own transform, as exported: its scale without the part's, and
    // its position without the part's offset (turned and scaled by the node)
    o.scale.divideScalar(s);
    o.position.sub(offset.set(ox, oy, oz).multiply(o.scale).applyQuaternion(o.quaternion));
    const meshes = (o as Mesh).isMesh ? [o as Mesh] : (o.children.filter((c) => (c as Mesh).isMesh) as Mesh[]);
    for (const { geometry } of meshes) {
      if (done.has(geometry)) continue;
      done.add(geometry);
      const p = geometry.attributes.position;
      const out = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i++) {
        out[i * 3] = ox + s * p.getX(i);
        out[i * 3 + 1] = oy + s * p.getY(i);
        out[i * 3 + 2] = oz + s * p.getZ(i);
      }
      geometry.setAttribute("position", new BufferAttribute(out, 3));
    }
  });
  scene.traverse((o) => {
    const { geometry } = o as Mesh;
    if (!(o as Mesh).isMesh || !geometry) return;
    let packed = false;
    for (const [name, a] of Object.entries(geometry.attributes)) {
      // (packed attributes come interleaved: meshopt pads each vertex to 4 bytes)
      if ((a as BufferAttribute).isBufferAttribute && a.array instanceof Float32Array) continue;
      packed = true;
      const out = new Float32Array(a.count * a.itemSize);
      for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) out[i * a.itemSize + c] = a.getComponent(i, c);
      if (name === "normal") {
        for (let i = 0; i < out.length; i += 3) {
          const l = Math.hypot(out[i], out[i + 1], out[i + 2]) || 1;
          out[i] /= l;
          out[i + 1] /= l;
          out[i + 2] /= l;
        }
      }
      geometry.setAttribute(name, new BufferAttribute(out, a.itemSize));
    }
    if (packed || done.has(geometry)) {
      geometry.computeBoundingBox();
      geometry.computeBoundingSphere();
    }
  });
}

/**
 * A picture (light map or surface map) as a texture, asked for at high
 * priority and decoded off the main thread before it's handed over: decoded
 * on first draw instead, the room's two dozen pictures held up its first
 * frame. High priority because the room's shell waits on them, while each
 * model can arrive on its own (models are asked for at low priority).
 */
function loadPicture(url: string) {
  const image = new Image();
  image.crossOrigin = "anonymous";
  image.decoding = "async";
  image.fetchPriority = "high";
  image.src = url;
  return image.decode().then(() => {
    const texture = new Texture(image);
    texture.needsUpdate = true;
    return texture;
  });
}

/**
 * A model's file, asked for at low priority: the pictures the room's shell
 * waits on come first (see loadPicture), then the models, which each appear
 * on their own.
 */
async function fetchModel(url: string) {
  const response = await fetch(url, { priority: "low" } as RequestInit);
  if (!response.ok) throw new Error(`${response.status} ${response.statusText} for ${url}`);
  return response.arrayBuffer();
}

/** The glTF loader the room uses (meshopt-compressed models), with retries. */
export class ReliableGLTFLoader extends GLTFLoader {
  constructor() {
    super();
    this.setMeshoptDecoder(typeof MeshoptDecoder === "function" ? MeshoptDecoder() : MeshoptDecoder);
  }
  load(url: string, onLoad: (gltf: GLTF) => void, onProgress?: (event: ProgressEvent) => void, onError?: (event: ErrorEvent) => void) {
    const base = LoaderUtils.extractUrlBase(url);
    withRetries(url, (u) => fetchModel(u).then((data) => new Promise<GLTF>((resolve, reject) => this.parse(data, base, resolve, reject)))).then((gltf) => {
      unpack(gltf.scene);
      onLoad(gltf);
    }, onError);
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
  load(url: string, onLoad: (texture: Texture) => void) {
    withRetries(url, loadPicture).then((texture) => {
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
  load(url: string, onLoad: (texture: Texture) => void) {
    super.load(url, (texture) => {
      texture.channel = 1;
      onLoad(texture);
    });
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
  load(url: string, onLoad: (texture: Texture) => void) {
    const colour = /-(color|detail)\.webp/.test(url);
    const finish = (texture: Texture) => {
      texture.flipY = false; // glTF UV convention, like every model's own maps
      texture.colorSpace = colour ? SRGBColorSpace : NoColorSpace;
      texture.wrapS = texture.wrapT = RepeatWrapping;
      texture.anisotropy = 8;
      texture.needsUpdate = true;
      onLoad(texture);
    };
    withRetries(url, loadPicture).then(finish, () => {
      console.warn(`Couldn't load ${url}; drawing that surface plainer instead.`);
      const neutral = /-normal\.webp/.test(url) ? [128, 128, 255, 255] : [255, 255, 255, 255];
      finish(new DataTexture(new Uint8Array(neutral), 1, 1));
    });
  }
}

