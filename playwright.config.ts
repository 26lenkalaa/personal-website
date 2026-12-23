import { defineConfig, devices } from "@playwright/test";

// Runs against the static export (npm run build with PAGES_BASE_PATH set),
// served the way GitHub Pages serves it.
// PORT lets several checkouts test their own builds side by side.
const PORT = Number(process.env.PORT ?? 4173);

// CI machines have no GPU: render WebGL in software (SwiftShader), which
// Chrome no longer falls back to on its own. SOFTWARE_GL=1 tries it locally.
const chromeGL =
  process.env.CI || process.env.SOFTWARE_GL ? { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } : {};

// WebKit on CI's Linux machines also draws WebGL on the CPU and is the slowest
// of the four: its project-page and room tests ran at 70-100% of the 90s limit
// and the slowest started timing out. Give the two WebKit projects twice the
// time there; locally (with a GPU) they keep the normal limit.
const webkitTimeout = process.env.CI ? 180_000 : undefined;

// Every project gets the live 3D room (see storageState below).
const origin = new URL(`http://localhost:${PORT}`).origin;
const room3d = { name: "room:3d", value: "1" };
// A live room that hasn't come up after about a minute gives way to the still
// (see patience() in ClubhouseCanvas). CI's GPU-less machines, busy with two
// workers, can take longer than that and still be fine, so the tests wait
// ten minutes; loading.spec.ts shortens it to see the fallback happen.
const patient = { name: "room:patience", value: "600" };
// WebKit on CI's Linux machines doesn't say its WebGL is drawn on the CPU (it
// names no software renderer), so Safari (desktop and iPhone) got the full-quality room at
// twice the resolution there, and its room tests took 2-4 minutes each. Tell
// the site it's GPU-less, so it gets the lighter room that Chrome's runs on
// SwiftShader already get. (Locally, with a GPU, it keeps the full room;
// SOFTWARE_GL=1 tries the lighter one, as it does for Chrome.)
const webkitState = process.env.CI || process.env.SOFTWARE_GL
  ? { cookies: [], origins: [{ origin, localStorage: [room3d, patient, { name: "room:gl", value: "software" }] }] }
  : undefined;

export default defineConfig({
  testDir: "e2e",
  // The 3D room compiles its shaders in software WebGL on CI, which is slow.
  timeout: 90_000,
  expect: { timeout: 30_000 },
  fullyParallel: true,
  workers: process.env.CI ? 2 : undefined,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: `http://localhost:${PORT}/personal-website/`,
    // Software-GL machines (CI) get a pre-rendered still of the room by default;
    // these tests are about the live 3D room, so ask for it. still.spec.ts
    // clears this to test what a visitor without a GPU really gets.
    storageState: { cookies: [], origins: [{ origin, localStorage: [room3d, patient] }] },
    viewport: { width: 1280, height: 800 },
    trace: "retain-on-failure",
  },
  // Desktop and phone sizes, in Chromium (Chrome, Edge, Android) and WebKit
  // (Safari's engine, which every iPhone browser uses).
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 }, launchOptions: chromeGL } },
    {
      name: "webkit",
      timeout: webkitTimeout,
      use: { ...devices["Desktop Safari"], viewport: { width: 1280, height: 800 }, ...(webkitState && { storageState: webkitState }) },
    },
    { name: "android", use: { ...devices["Pixel 7"], launchOptions: chromeGL } },
    // (on CI it has desktop Safari's lighter room too: the same WebKit, drawing on the CPU unannounced)
    { name: "iphone", timeout: webkitTimeout, use: { ...devices["iPhone 15"], ...(webkitState && { storageState: webkitState }) } },
  ],
  webServer: {
    command: "node scripts/serve-out.mjs",
    url: `http://localhost:${PORT}/personal-website/`,
    reuseExistingServer: !process.env.CI,
    env: { PORT: String(PORT) },
  },
});
