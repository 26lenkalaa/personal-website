// Post-build smoke test for the static export: every route was generated,
// each page has its title and core tags, and the icons and preview image exist.
// Run after `npm run build` (the deploy workflow does this before publishing).
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";

const out = "out";
const projects = readFileSync("src/content/projects.ts", "utf8").match(/slug: "([^"]+)"/g).map((s) => s.slice(7, -1));

const posts = (readFileSync("src/content/posts.ts", "utf8").match(/slug: "([^"]+)"/g) ?? []).map((s) => s.slice(7, -1));

const pages = ["", "about", "projects", "blog", "resume", "contact", "simple", ...projects.map((p) => `projects/${p}`), ...posts.map((p) => `blog/${p}`)];
// Every Blender model and baked light map the room loads must make it into the export.
const models = readdirSync("public/models").filter((f) => f.endsWith(".glb")).map((f) => `models/${f}`);
const lightmaps = readdirSync("public/lightmaps").filter((f) => f.endsWith(".webp")).map((f) => `lightmaps/${f}`);
const files = ["icon-32.png", "icon-48.png", "apple-touch-icon.png", "favicon.ico", "opengraph-image.jpg", "resume.pdf", "abhinav-336.webp", ...models, ...lightmaps];

const failures = [];
for (const page of pages) {
  const file = join(out, page, "index.html");
  if (!existsSync(file)) {
    failures.push(`missing page: /${page}`);
    continue;
  }
  const html = readFileSync(file, "utf8");
  if (!/<title>[^<]+<\/title>/.test(html)) failures.push(`no <title> on /${page}`);
  if (!html.includes('property="og:image"')) failures.push(`no og:image on /${page}`);
  if (!html.includes('rel="icon"')) failures.push(`no icon link on /${page}`);
  // Local links and images must carry the GitHub Pages base path, or they 404 there.
  const base = process.env.PAGES_BASE_PATH ?? "/personal-website";
  for (const [, url] of html.matchAll(/(?:src|href)="(\/[^"/][^"]*)"/g)) {
    if (!url.startsWith(base + "/") && url !== base) failures.push(`/${page} links ${url} without the base path`);
  }
}
for (const f of files) if (!existsSync(join(out, f))) failures.push(`missing file: ${f}`);

if (failures.length) {
  console.error(`Smoke test failed:\n- ${failures.join("\n- ")}`);
  process.exit(1);
}
console.log(`Smoke test passed: ${pages.length} pages, ${files.length} files.`);
