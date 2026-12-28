import { defineConfig, devices } from "@playwright/test";

// Runs against the static export (PAGES_BASE_PATH=/personal-website npm run build),
// served the way GitHub Pages serves it. PORT lets two checkouts test side by side.
const PORT = Number(process.env.PORT ?? 4173);

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: { baseURL: `http://localhost:${PORT}/personal-website/`, trace: "retain-on-failure" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["iPhone 15"] } }, // Safari's engine, at a phone's size
  ],
  webServer: {
    command: "node scripts/serve-out.mjs",
    url: `http://localhost:${PORT}/personal-website/`,
    reuseExistingServer: !process.env.CI,
    env: { PORT: String(PORT) },
  },
});
