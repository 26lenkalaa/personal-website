import { defineConfig, devices } from "@playwright/test";

// Runs against the static export (npm run build with PAGES_BASE_PATH set),
// served the way GitHub Pages serves it.
const PORT = 4173;

// CI machines have no GPU: render WebGL in software (SwiftShader), which
// Chrome no longer falls back to on its own. SOFTWARE_GL=1 tries it locally.
const chromeGL =
  process.env.CI || process.env.SOFTWARE_GL ? { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"] } : {};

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
    viewport: { width: 1280, height: 800 },
    trace: "retain-on-failure",
  },
  // Desktop and phone sizes, in Chromium (Chrome, Edge, Android) and WebKit
  // (Safari's engine, which every iPhone browser uses).
  projects: [
    { name: "chromium", use: { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 }, launchOptions: chromeGL } },
    { name: "webkit", use: { ...devices["Desktop Safari"], viewport: { width: 1280, height: 800 } } },
    { name: "android", use: { ...devices["Pixel 7"], launchOptions: chromeGL } },
    { name: "iphone", use: { ...devices["iPhone 15"] } },
  ],
  webServer: {
    command: "node scripts/serve-out.mjs",
    url: `http://localhost:${PORT}/personal-website/`,
    reuseExistingServer: !process.env.CI,
    env: { PORT: String(PORT) },
  },
});
