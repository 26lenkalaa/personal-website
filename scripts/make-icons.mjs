// Draws the site icons from the club crest (src/lib/crest.ts) in a headless
// browser: icon-32.png, icon-48.png, apple-touch-icon.png and favicon.ico.
// Run: node scripts/make-icons.mjs   (then bump ICON_VERSION in src/app/layout.tsx)
import { readFileSync, writeFileSync } from "node:fs";
import ts from "typescript";
import { chromium } from "playwright";

const source = readFileSync(new URL("../src/lib/crest.ts", import.meta.url), "utf8");
const js = ts.transpileModule(source, { compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.ESNext } }).outputText.replace(/^export /gm, "");

const browser = await chromium.launch();
const page = await browser.newPage();
await page.setContent("<html><body></body></html>");
await page.addScriptTag({ content: `${js}\nwindow.drawCrestBadge = drawCrestBadge;` });

async function render(size, { background = null, initials = "", scale = 0.78 } = {}) {
  const b64 = await page.evaluate(
    ({ size, background, initials, scale }) => {
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const ctx = c.getContext("2d");
      if (background) {
        ctx.fillStyle = background;
        ctx.fillRect(0, 0, size, size);
      }
      // the badge is about 1.18x as tall as it is wide: fit its height
      const w = (size * scale) / 1.18;
      window.drawCrestBadge(ctx, size / 2, size / 2, w, { initials, font: "Helvetica, Arial, sans-serif" });
      return c.toDataURL("image/png").split(",")[1];
    },
    { size, background, initials, scale },
  );
  return Buffer.from(b64, "base64");
}

const png32 = await render(32, { scale: 0.94 });
const png48 = await render(48, { scale: 0.94 });
// iOS fills transparency with black, so the home-screen icon gets the room's night navy behind it
const png180 = await render(180, { background: "#070b1a", initials: "AL", scale: 0.78 });
await browser.close();

writeFileSync(new URL("../public/icon-32.png", import.meta.url), png32);
writeFileSync(new URL("../public/icon-48.png", import.meta.url), png48);
writeFileSync(new URL("../public/apple-touch-icon.png", import.meta.url), png180);

// favicon.ico holding the 32 and 48 px PNGs (ICO allows PNG-compressed entries)
const images = [
  [32, png32],
  [48, png48],
];
const header = Buffer.alloc(6);
header.writeUInt16LE(0, 0);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(images.length, 4);
let offset = 6 + 16 * images.length;
const entries = images.map(([size, data]) => {
  const e = Buffer.alloc(16);
  e.writeUInt8(size, 0);
  e.writeUInt8(size, 1);
  e.writeUInt8(0, 2);
  e.writeUInt8(0, 3);
  e.writeUInt16LE(1, 4);
  e.writeUInt16LE(32, 6);
  e.writeUInt32LE(data.length, 8);
  e.writeUInt32LE(offset, 12);
  offset += data.length;
  return e;
});
writeFileSync(new URL("../public/favicon.ico", import.meta.url), Buffer.concat([header, ...entries, ...images.map(([, d]) => d)]));
console.log("wrote icon-32.png, icon-48.png, apple-touch-icon.png, favicon.ico");
