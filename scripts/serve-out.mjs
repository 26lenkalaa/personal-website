// Serves the static export in out/ under the GitHub Pages base path, the way
// Pages does: /personal-website/about/ -> out/about/index.html. Used by the
// Playwright tests so they run against the real build, not the dev server.
// GZIP=1 also compresses what Pages compresses (pages, code, styles and the
// models; not images or fonts, which are compressed already), for measuring
// load times as visitors see them (scripts/measure-load.mjs). TLS_KEY and
// TLS_CERT (a self-signed pair's files) serve over HTTPS with HTTP/2, as Pages
// does, so many requests share one connection instead of queueing six at a time.
import { createServer } from "node:http";
import { createSecureServer } from "node:http2";
import { readFileSync } from "node:fs";
import { readFile, stat } from "node:fs/promises";
import { extname, join, normalize, resolve } from "node:path";
import { gzipSync } from "node:zlib";

// OUT_DIR serves another build (for before/after measurements)
const ROOT = resolve(process.cwd(), process.env.OUT_DIR ?? "out");
const BASE = process.env.PAGES_BASE_PATH ?? "/personal-website";
const PORT = Number(process.env.PORT ?? 4173);
const GZIP = process.env.GZIP === "1";
const COMPRESSED = new Set([".html", ".js", ".css", ".json", ".svg", ".txt", ".glb", ".xml", ".ico"]);
const zipped = new Map();
const TYPES = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".jpg": "image/jpeg",
  ".ico": "image/vnd.microsoft.icon",
  ".webp": "image/webp",
  ".pdf": "application/pdf",
  ".woff2": "font/woff2",
  ".txt": "text/plain; charset=utf-8",
  ".glb": "model/gltf-binary",
  ".xml": "application/xml",
};

const tls = process.env.TLS_KEY && process.env.TLS_CERT;
const serve = (handler) =>
  tls ? createSecureServer({ key: readFileSync(process.env.TLS_KEY), cert: readFileSync(process.env.TLS_CERT), allowHTTP1: true }, handler) : createServer(handler);

serve(async (req, res) => {
  const url = new URL(req.url ?? "/", "http://x");
  if (!url.pathname.startsWith(BASE)) {
    res.writeHead(404);
    res.end("not found");
    return;
  }
  let rel = normalize(decodeURIComponent(url.pathname.slice(BASE.length))).replace(/^(\.\.[/\\])+/, "");
  let file = join(ROOT, rel);
  try {
    if ((await stat(file)).isDirectory()) file = join(file, "index.html");
  } catch {
    file = join(ROOT, "404.html");
    res.statusCode = 404;
  }
  try {
    let body = await readFile(file);
    res.setHeader("content-type", TYPES[extname(file)] ?? "application/octet-stream");
    if (GZIP && COMPRESSED.has(extname(file)) && /\bgzip\b/.test(req.headers["accept-encoding"] ?? "")) {
      // keyed by the file's contents' date and size, so a rebuild is never served stale
      const { mtimeMs, size } = await stat(file);
      const key = `${file}:${mtimeMs}:${size}`;
      if (!zipped.has(key)) zipped.set(key, gzipSync(body, { level: 6 }));
      body = zipped.get(key);
      res.setHeader("content-encoding", "gzip");
      res.setHeader("vary", "accept-encoding");
    }
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end("not found");
  }
}).listen(PORT, () => console.log(`serving out/ at ${tls ? "https" : "http"}://localhost:${PORT}${BASE}/`));
