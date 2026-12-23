// Makes the room's models smaller to download, without changing how they look.
//
//   npm i --no-save @gltf-transform/core@4 @gltf-transform/extensions@4 @gltf-transform/functions@4 meshoptimizer@0.25
//   node scripts/optimize-models.mjs [file.glb ...]        (default: every model in public/models)
//
// Run it again after re-exporting a model from Blender, which writes full
// 32-bit floats. A model already optimised is left as it is.
//
// Blender exports every vertex value as a 32-bit float, compressed losslessly
// (EXT_meshopt_compression); most of those bits are noise far below anything
// visible, and noise doesn't compress. Here they're stored as 16-bit integers
// (KHR_mesh_quantization), which meshopt and then GitHub Pages' gzip squeeze
// far better:
// - positions on a grid of 1/32767 of each part's size (0.1 mm across a 3 m
//   part, microns on a trophy), with the part's offset and scale moved onto its
//   node, as the extension intends, so any glTF viewer shows it right
// - normals to 1/511 per component (a tenth of a degree)
// - texture coordinates in 0-1 (light maps, lettering) to 1/16383, a small
//   fraction of a texel on every map; ones that tile beyond that range stay
//   floats
// The page turns them back into the same 32-bit floats as they load
// (ReliableGLTFLoader in src/components/clubhouse/loaders.ts), and puts each
// node's own position and scale back, so the room's code sees the models
// exactly as Blender exported them, to within those grids.
//
// Parts of a model nothing in the room uses are dropped (UNUSED below).
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS, EXTMeshoptCompression, KHRMeshQuantization } from "@gltf-transform/extensions";
import { prune, reorder } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import { join } from "node:path";

const DIR = "public/models";
// shirt.glb and hanger.glb are being reworked separately: leave them as exported
const SKIP = new Set(["shirt.glb", "hanger.glb"]);
// clutter.glb: only the bottle and the folded towel are placed (Lockers.tsx)
const UNUSED = { "clutter.glb": ["KitBag", "TowelDraped"] };

await MeshoptDecoder.ready;
await MeshoptEncoder.ready;
const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({ "meshopt.decoder": MeshoptDecoder, "meshopt.encoder": MeshoptEncoder });

const FLOAT = 5126;
const isFloat = (a) => a.getComponentType() === FLOAT;

// Precision kept, in bits (POS_BITS, NRM_BITS and UV_BITS override them, for trials).
const BITS = { POSITION: Number(process.env.POS_BITS ?? 15), NORMAL: Number(process.env.NRM_BITS ?? 10), TEXCOORD: Number(process.env.UV_BITS ?? 14) };

/**
 * Floats in [-1, 1] as normalised signed 16-bit integers, to `bits` of
 * precision; the bits below are left zero, which costs nothing compressed.
 */
function toInt16(src, bits) {
  const out = new Int16Array(src.length);
  const shift = 2 ** (16 - bits);
  for (let i = 0; i < src.length; i++) out[i] = Math.max(-32767, Math.min(32767, Math.round((src[i] * 32767) / shift) * shift));
  return out;
}
/** Floats in [0, 1] as normalised unsigned 16-bit integers, likewise. */
function toUint16(src, bits) {
  const out = new Uint16Array(src.length);
  const shift = 2 ** (16 - bits);
  for (let i = 0; i < src.length; i++) out[i] = Math.max(0, Math.min(65535, Math.round((src[i] * 65535) / shift) * shift));
  return out;
}

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** v turned by the unit quaternion [x, y, z, w]: v + 2w(q x v) + 2 q x (q x v). */
function rotate(v, [x, y, z, w]) {
  const q = [x, y, z];
  const c = cross(q, v);
  const cc = cross(q, c);
  return [0, 1, 2].map((i) => v[i] + 2 * w * c[i] + 2 * cc[i]);
}

/**
 * Stores a mesh's positions as 16-bit integers in its own bounding cube, and
 * moves that cube's offset and scale onto the node(s) drawing it (recorded in
 * the node's extras as `dequantize`, so the loader can move them back).
 */
function quantizePositions(doc, mesh) {
  const nodes = mesh.listParents().filter((p) => p.propertyType === "Node");
  // a part with children (the laptop's lid carries its screen) would scale them too
  if (!nodes.length || nodes.some((n) => n.listChildren().length)) return false;
  const accessors = new Set(mesh.listPrimitives().map((p) => p.getAttribute("POSITION")).filter((a) => a && isFloat(a)));
  if (!accessors.size) return false;
  const min = [Infinity, Infinity, Infinity], max = [-Infinity, -Infinity, -Infinity];
  for (const a of accessors) {
    const arr = a.getArray();
    for (let i = 0; i < arr.length; i++) {
      min[i % 3] = Math.min(min[i % 3], arr[i]);
      max[i % 3] = Math.max(max[i % 3], arr[i]);
    }
  }
  const offset = min.map((m, i) => (m + max[i]) / 2);
  // whole numbers up to +-(2^(bits-1) - 1) across the part's bounding cube
  const steps = 2 ** (BITS.POSITION - 1) - 1;
  const scale = (Math.max(...max.map((m, i) => (m - min[i]) / 2)) || 1) / steps;
  for (const a of accessors) {
    const arr = a.getArray();
    const q = new Int16Array(arr.length);
    for (let i = 0; i < arr.length; i++) q[i] = Math.round((arr[i] - offset[i % 3]) / scale);
    a.setArray(q).setNormalized(false);
  }
  for (const node of nodes) {
    // node * translate(offset) * scale(s): the node's rotation turns the offset
    const t = node.getTranslation(), r = node.getRotation(), s = node.getScale();
    const rv = rotate([offset[0] * s[0], offset[1] * s[1], offset[2] * s[2]], r);
    node.setTranslation([t[0] + rv[0], t[1] + rv[1], t[2] + rv[2]]);
    node.setScale([s[0] * scale, s[1] * scale, s[2] * scale]);
    node.setExtras({ ...node.getExtras(), dequantize: [...offset, scale] });
  }
  return true;
}

/** The model packed as above; with `reorder`, its vertices also reordered for the compressor. */
async function pack(file, base, { reordered }) {
  const doc = await io.read(file);
  const root = doc.getRoot();
  for (const drop of UNUSED[base] ?? []) root.listNodes().find((n) => n.getName() === drop)?.dispose();
  // what the removed parts left behind; empty nodes stay (some are landmarks looked up by name)
  await doc.transform(prune({ keepLeaves: true, keepAttributes: true, keepIndices: true, keepExtras: true, keepSolidTextures: true }));
  for (const mesh of root.listMeshes()) {
    if (mesh.listPrimitives().some((p) => p.listTargets().length)) continue; // morph targets: left as they are
    quantizePositions(doc, mesh);
    const done = new Set();
    for (const prim of mesh.listPrimitives()) {
      for (const semantic of prim.listSemantics()) {
        const a = prim.getAttribute(semantic);
        if (done.has(a) || !isFloat(a)) continue;
        done.add(a);
        if (semantic === "NORMAL") a.setArray(toInt16(a.getArray(), BITS.NORMAL)).setNormalized(true);
        else if (semantic.startsWith("TEXCOORD")) {
          const arr = a.getArray();
          let lo = Infinity, hi = -Infinity;
          for (const v of arr) {
            lo = Math.min(lo, v);
            hi = Math.max(hi, v);
          }
          if (lo >= 0 && hi <= 1) a.setArray(toUint16(arr, BITS.TEXCOORD)).setNormalized(true);
        }
      }
    }
  }
  // the vertex cache's order (each triangle keeps its winding): smaller for some models, larger
  // for others whose export order already suits the compressor
  if (reordered) await doc.transform(reorder({ encoder: MeshoptEncoder, target: "size" }));
  doc.createExtension(KHRMeshQuantization).setRequired(true);
  doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
  return io.writeBinary(doc);
}

// What a visitor downloads: GitHub Pages gzips models.
const wire = (bytes) => gzipSync(bytes, { level: 6 }).byteLength;

const files = process.argv.slice(2).length ? process.argv.slice(2) : readdirSync(DIR).filter((f) => f.endsWith(".glb")).sort();
let before = 0, after = 0;
for (const name of files) {
  const file = name.includes("/") ? name : join(DIR, name);
  const base = file.split("/").pop();
  if (SKIP.has(base)) continue;
  const original = readFileSync(file);
  if ((await io.readBinary(original)).getRoot().listExtensionsUsed().some((e) => e.extensionName === "KHR_mesh_quantization")) {
    console.log(`${base.padEnd(26)} already optimised`);
    continue;
  }
  // Whichever is smallest to download. A model with nothing to drop stays as
  // exported if packing it doesn't pay (a few smooth ones compress as well already).
  const candidates = [await pack(file, base, { reordered: false }), await pack(file, base, { reordered: true })];
  if (!UNUSED[base]) candidates.push(original);
  const best = candidates.reduce((a, b) => (wire(b) < wire(a) ? b : a));
  if (best !== original) writeFileSync(file, best);
  before += wire(original);
  after += wire(best);
  const how = best === original ? "kept as exported" : best === candidates[1] ? "packed, reordered" : "packed";
  console.log(`${base.padEnd(26)} ${(wire(original) / 1024).toFixed(0).padStart(5)} KB -> ${(wire(best) / 1024).toFixed(0).padStart(5)} KB gzipped (${how})`);
}
console.log(`total ${(before / 1024).toFixed(0)} KB -> ${(after / 1024).toFixed(0)} KB gzipped`);
