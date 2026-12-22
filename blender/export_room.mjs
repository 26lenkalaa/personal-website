// Saves the built room (with the temporary export hook mounted, see README.md) as
// blender/room.glb for bake_room.py:  node blender/export_room.mjs [site-url]
// Accessors whose bounds came out as null (NaN vertices: bake_room.py drops those
// meshes) get zeros instead, or Blender's importer refuses the whole file.
import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const url = process.argv[2] ?? "http://localhost:4201/personal-website/";
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu"] });
const page = await (await browser.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
page.on("console", (m) => m.type() === "error" && console.log("console error:", m.text()));
await page.goto(`${url}?export-scene`);
await page.waitForFunction(() => typeof window.__glb === "string", null, { timeout: 180000 });
const glb = Buffer.from(await page.evaluate(() => window.__glb), "base64");
console.log("overlays left out:", await page.evaluate(() => window.__dropped));
await browser.close();

// patch the JSON chunk: null bounds -> 0
const jsonLen = glb.readUInt32LE(12);
const json = JSON.parse(glb.subarray(20, 20 + jsonLen).toString("utf8"));
let patched = 0;
for (const a of json.accessors ?? []) {
  for (const k of ["min", "max"]) {
    if (Array.isArray(a[k]) && a[k].some((v) => v === null)) {
      a[k] = a[k].map((v) => v ?? 0);
      patched++;
    }
  }
}
let text = JSON.stringify(json);
while (Buffer.byteLength(text) % 4) text += " ";
const jsonBuf = Buffer.from(text, "utf8");
const rest = glb.subarray(20 + jsonLen);
const header = Buffer.alloc(20);
header.writeUInt32LE(0x46546c67, 0);
header.writeUInt32LE(2, 4);
header.writeUInt32LE(20 + jsonBuf.length + rest.length, 8);
header.writeUInt32LE(jsonBuf.length, 12);
header.writeUInt32LE(0x4e4f534a, 16);
const out = join(dirname(fileURLToPath(import.meta.url)), "room.glb");
writeFileSync(out, Buffer.concat([header, jsonBuf, rest]));
console.log("patched bounds:", patched, "saved", out, Math.round((20 + jsonBuf.length + rest.length) / 1024), "KB");
