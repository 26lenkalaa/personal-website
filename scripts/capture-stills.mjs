// Captures the pre-rendered stills of the 3D room (public/stills/) for visitors
// without a GPU, from the real room, plus where each station's link sits in the
// overview. Needs a GPU machine: it drives Chromium with Metal (--use-angle=metal).
//
//   PAGES_BASE_PATH=/personal-website npm run build
//   PORT=4205 node scripts/serve-out.mjs &
//   node scripts/capture-stills.mjs http://localhost:4205/personal-website/
//
// Re-run after any visual change to the room, then commit public/stills/.
// (Uses sharp, which Next.js already installs, to write optimised WebP.)
import { chromium } from "playwright";
import sharp from "sharp";
import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync, statSync } from "node:fs";
import { join } from "node:path";

const BASE = process.argv[2] ?? "http://localhost:4173/personal-website/";
const OUT = join(process.cwd(), "public", "stills");
mkdirSync(OUT, { recursive: true });

const SETS = {
  desktop: { prefix: "d", viewport: { width: 1920, height: 1200 }, scale: 1, quality: 82, maxKB: 250 },
  phone: { prefix: "p", viewport: { width: 390, height: 844 }, scale: 2, quality: 78, maxKB: 200, mobile: true },
};
const PAGES = { home: "", about: "about/", projects: "projects/", resume: "resume/", blog: "blog/", contact: "contact/" };
// The hover label each station's hotspot carries in the room (see Hotspot).
const LABELS = { about: "my locker", projects: "the trophy cabinet", resume: "tactics board", blog: "the boot room", contact: "the tunnel" };

/** Hides everything but the 3D canvas, so the picture is the room alone. */
const hideUI = () => {
  const root = document.querySelector("[data-room]");
  const canvas = root.querySelector("canvas");
  const walk = (node) => {
    for (const child of node.children) {
      if (child === canvas) continue;
      if (child.contains(canvas)) walk(child);
      else child.style.setProperty("display", "none", "important");
    }
  };
  walk(root);
  for (let el = root; el && el !== document.body; el = el.parentElement)
    for (const sib of el.parentElement.children) if (sib !== el) sib.style.setProperty("display", "none", "important");
  document.documentElement.style.cursor = "none";
};

const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu", "--ignore-gpu-blocklist"] });
const manifest = { v: "", sets: {} };
const hash = createHash("sha1");

for (const [name, set] of Object.entries(SETS)) {
  const ctx = await browser.newContext({
    viewport: set.viewport,
    deviceScaleFactor: set.scale,
    isMobile: !!set.mobile,
    hasTouch: !!set.mobile,
  });
  const entry = { w: set.viewport.width * set.scale, h: set.viewport.height * set.scale, images: {}, spots: {} };
  for (const [key, path] of Object.entries(PAGES)) {
    const page = await ctx.newPage();
    await page.goto(`${BASE}${path}?room=3d`);
    await page.locator('div[aria-hidden="true"]', { hasText: /Loading the room|taking longer/ }).waitFor({ state: "attached", timeout: 120_000 });
    if (!set.mobile) await page.mouse.move(set.viewport.width - 4, set.viewport.height - 4);
    await page.waitForTimeout(key === "home" ? 4500 : 6000); // the camera move and the overview's slow drift
    const probe = () =>
      page.evaluate((labels) => {
        const out = {};
        for (const [k, text] of Object.entries(labels)) {
          const span = [...document.querySelectorAll("span")].find((s) => s.textContent?.trim().toLowerCase() === text);
          const r = span?.getBoundingClientRect();
          // span, a 2px gap and the 28px arrow: the object is just past its tip
          if (r) out[k] = { x: r.x + r.width / 2, y: r.bottom + 2 + 28 + 14 };
        }
        return out;
      }, LABELS);
    const before = key === "home" ? await probe() : {};
    await page.evaluate(hideUI);
    await page.waitForTimeout(400);
    const png = await page.screenshot({ type: "png" });
    let q = set.quality;
    let buf;
    do {
      buf = await sharp(png).webp({ quality: q, effort: 6, smartSubsample: true }).toBuffer();
      q -= 4;
    } while (buf.length > set.maxKB * 1024 && q > 40);
    const file = `${set.prefix}-${key}.webp`;
    writeFileSync(join(OUT, file), buf);
    hash.update(buf);
    entry.images[key] = file;
    for (const k of Object.keys(before)) {
      // as a fraction of the picture
      entry.spots[k] = {
        x: +(before[k].x / set.viewport.width).toFixed(4),
        y: +(before[k].y / set.viewport.height).toFixed(4),
      };
    }
    console.log(name, key, `${(buf.length / 1024).toFixed(0)} KB`, key === "home" ? JSON.stringify(entry.spots) : "");
    await page.close();
  }
  manifest.sets[name] = entry;
  await ctx.close();
}
await browser.close();
manifest.v = hash.digest("hex").slice(0, 10);
writeFileSync(join(OUT, "manifest.json"), JSON.stringify(manifest, null, 1) + "\n");
console.log("wrote", join(OUT, "manifest.json"), "v", manifest.v);
