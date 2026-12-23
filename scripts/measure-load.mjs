// Measures how fast the room loads, the way a first-time visitor sees it:
// a fresh browser (nothing cached), on a GPU, over a throttled connection.
//
//   GZIP=1 TLS_KEY=key.pem TLS_CERT=cert.pem PORT=4212 node scripts/serve-out.mjs &
//   node scripts/measure-load.mjs https://localhost:4212/personal-website/ [runs] [out.json]
// (gzip and HTTP/2 over HTTPS, as GitHub Pages serves the site; a self-signed
// pair will do: openssl req -x509 -newkey rsa:2048 -nodes -keyout key.pem
// -out cert.pem -days 30 -subj /CN=localhost)
//
// For each connection (Fast 3G, 4G, unthrottled) and screen (desktop
// 1440x900, phone 390x844) it records, as the median of `runs`:
// - hud: when the HUD's corner panel is first drawn (it appears once the page's
//   code has started)
// - fcp: the browser's first contentful paint (the loader)
// - ready: when the room is up (the loader turns aria-hidden="true")
// - files-done: when the last of the room's models, light maps and surface maps
//   arrived (measured from the request for the page)
// - before: how many requests were made before the room was up, and their bytes
// - bytes / requests: everything transferred in the first 8 s after that
// Byte counts are what crossed the wire (compressed where the server compressed).
import { chromium } from "@playwright/test";
import { writeFileSync } from "node:fs";

const [URL_ = "http://localhost:4212/personal-website/", RUNS = "1", OUT] = process.argv.slice(2);
const runs = Number(RUNS);

// Chrome DevTools' presets (throughput in bytes per second, latency in ms).
const NETWORKS = {
  "fast-3g": { latency: 562.5, downloadThroughput: (1.44e6 / 8) | 0, uploadThroughput: (675e3 / 8) | 0 },
  "4g": { latency: 165, downloadThroughput: (9e6 / 8) | 0, uploadThroughput: (1.5e6 / 8) | 0 },
  none: null,
};
const SCREENS = {
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 },
  phone: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true },
};
const only = (process.env.ONLY ?? "").split(",").filter(Boolean);

// Runs in the page before anything else: watches for the HUD and the loader.
const probe = () => {
  performance.setResourceTimingBufferSize(5000);
  const m = (window.__load = { hud: null, fcp: null, ready: null, before: null });
  new PerformanceObserver((list) => {
    for (const e of list.getEntries()) if (e.name === "first-contentful-paint") m.fcp = e.startTime;
  }).observe({ type: "paint", buffered: true });
  const tick = () => {
    if (m.hud === null) {
      const hud = document.querySelector("div.fixed.left-4.top-4");
      if (hud && hud.textContent && Number(getComputedStyle(hud).opacity) > 0.5) m.hud = performance.now();
    }
    if (m.ready === null) {
      const loader = [...document.querySelectorAll('div[aria-hidden="true"]')].find((d) => /Loading the room|taking longer/.test(d.textContent ?? ""));
      if (loader) {
        m.ready = performance.now();
        const res = performance.getEntriesByType("resource").filter((r) => r.startTime < m.ready);
        m.before = { requests: res.length + 1, bytes: res.reduce((s, r) => s + r.transferSize, 0), names: res.map((r) => r.name.replace(/^.*\/personal-website/, "").replace(/\?.*$/, "")) };
      }
    }
    if (m.hud === null || m.ready === null) requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
};

async function once(browser, net, screen) {
  const context = await browser.newContext({ ...SCREENS[screen], ignoreHTTPSErrors: true });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send("Network.enable");
  await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
  if (NETWORKS[net]) await cdp.send("Network.emulateNetworkConditions", { offline: false, ...NETWORKS[net] });
  // every response's bytes on the wire
  let wire = 0, requests = 0;
  const sizes = new Map();
  cdp.on("Network.loadingFinished", (e) => {
    wire += e.encodedDataLength;
    requests++;
    sizes.set(e.requestId, e.encodedDataLength);
  });
  const urls = new Map();
  const timeline = new Map();
  let navStart = null;
  cdp.on("Network.requestWillBeSent", (e) => {
    urls.set(e.requestId, e.request.url);
    navStart ??= e.timestamp;
    timeline.set(e.requestId, { start: e.timestamp, priority: e.request.initialPriority });
  });
  cdp.on("Network.loadingFinished", (e) => {
    const t = timeline.get(e.requestId);
    if (t) t.end = e.timestamp;
  });
  await page.addInitScript(probe);
  const t0 = Date.now();
  await page.goto(URL_, { waitUntil: "commit" });
  await page.waitForFunction(() => window.__load?.ready !== null && window.__load?.hud !== null, null, { timeout: 180_000, polling: 100 });
  const m = await page.evaluate(() => ({ ...window.__load, protocol: performance.getEntriesByType("navigation")[0]?.nextHopProtocol }));
  // let the rest (models streamed after the first frame) finish
  await page.waitForTimeout(8000);
  const files = [...sizes].map(([id, b]) => [urls.get(id)?.replace(/^.*\/personal-website/, "").replace(/\?.*$/, ""), b]).sort((a, b) => b[1] - a[1]);
  const short = (u) => u?.replace(/^.*\/personal-website/, "").replace(/\?.*$/, "");
  const tl = [...timeline].map(([id, t]) => [short(urls.get(id)), Math.round((t.start - navStart) * 1000), t.end ? Math.round((t.end - navStart) * 1000) : null, t.priority, sizes.get(id)]).sort((a, b) => a[1] - b[1]);
  await context.close();
  // when the last of the room's own files (models, light maps, surface maps) arrived
  const complete = Math.max(...tl.filter(([u]) => /^\/(models|lightmaps|textures)\//.test(u ?? "")).map(([, , end]) => end ?? 0));
  return { complete, timeline: tl, protocol: m.protocol, hud: m.hud, fcp: m.fcp, ready: m.ready, before: m.before, bytes: wire, requests, files, wall: Date.now() - t0 };
}

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
const browser = await chromium.launch({ args: ["--use-angle=metal", "--enable-gpu"] });
const results = {};
for (const net of Object.keys(NETWORKS)) {
  for (const screen of Object.keys(SCREENS)) {
    const key = `${net}/${screen}`;
    if (only.length && !only.some((o) => key.includes(o))) continue;
    const all = [];
    for (let i = 0; i < runs; i++) all.push(await once(browser, net, screen));
    const pick = (f) => median(all.map(f));
    results[key] = {
      hud: pick((r) => r.hud),
      fcp: pick((r) => r.fcp),
      ready: pick((r) => r.ready),
      complete: pick((r) => r.complete),
      beforeRequests: pick((r) => r.before.requests),
      beforeBytes: pick((r) => r.before.bytes),
      bytes: pick((r) => r.bytes),
      requests: pick((r) => r.requests),
      runs: all.map((r) => Math.round(r.ready)),
      sample: all[0],
    };
    const r = results[key];
    console.log(
      `${key.padEnd(16)} ${r.sample.protocol} hud ${(r.hud / 1000).toFixed(2)}s  fcp ${(r.fcp / 1000).toFixed(2)}s  ready ${(r.ready / 1000).toFixed(2)}s [${r.runs.join(", ")}]  files-done ${(r.complete / 1000).toFixed(2)}s  ` +
        `before-ready ${r.beforeRequests} req ${(r.beforeBytes / 1024).toFixed(0)} KB  total ${r.requests} req ${(r.bytes / 1024).toFixed(0)} KB`,
    );
  }
}
await browser.close();
if (OUT) writeFileSync(OUT, JSON.stringify(results, null, 2));
