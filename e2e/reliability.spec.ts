import { expect, type Page, test } from "@playwright/test";
import { waitForRoom } from "./helpers";

// A first visit can hit a dropped request (a flaky connection, or a deploy
// swapping files mid-visit). One failed file must never stop the room loading.
// Desktop Chromium is enough to prove the loading logic; it's the same code
// everywhere, and each test loads the whole room.
test.describe("loading reliability", () => {
  test.skip(({ browserName, isMobile }) => browserName !== "chromium" || isMobile, "desktop Chromium only");

  // (a room that failed gives way to the still, with a note saying so)
  const broken = (page: Page) => page.locator("[data-room-fallback]");

  /** Fails requests for `file` (all of them, or only the first) and counts them. */
  async function failRequests(page: Page, file: string, onlyFirst: boolean) {
    const seen: string[] = [];
    // light maps may sit in a look's own folder (lightmaps/<look>/...)
    const lightmap = file.startsWith("lightmaps/") ? file.slice("lightmaps/".length) : null;
    const matches = (path: string) => path.endsWith(`/${file}`) || (lightmap !== null && /\/lightmaps\/(?:[\w-]+\/)?/.test(path) && path.endsWith(`/${lightmap}`));
    await page.route((url) => matches(url.pathname), (route) => {
      seen.push(route.request().url());
      return onlyFirst && seen.length > 1 ? route.continue() : route.abort("failed");
    });
    return seen;
  }

  test("a light map and a model whose first download fails are retried", async ({ page }) => {
    const lightmap = await failRequests(page, "lightmaps/shell-wall-back-right.webp", true);
    const model = await failRequests(page, "models/locker.glb", true);
    await page.goto("");
    await waitForRoom(page);
    await expect(broken(page)).toHaveCount(0);
    // retried with a fresh URL, which then loaded
    await expect.poll(() => lightmap.length).toBeGreaterThanOrEqual(2);
    await expect.poll(() => model.length).toBeGreaterThanOrEqual(2);
    expect(lightmap[1]).toContain("retry=1");
    expect(model[1]).toContain("retry=1");
  });

  test("a light map that never loads leaves the room standing", async ({ page }) => {
    const tries = await failRequests(page, "lightmaps/shell-floor.webp", false);
    await page.goto("");
    await waitForRoom(page);
    await expect(broken(page)).toHaveCount(0);
    expect(tries.length).toBe(4); // the first try and three retries
  });

  test("a model that never loads is left out, not the whole room", async ({ page }) => {
    await failRequests(page, "models/tunnel.glb", false);
    await page.goto("");
    await waitForRoom(page);
    await expect(broken(page)).toHaveCount(0);
    // the rest of the room still works: its objects are still there to click
    await expect(page.locator("span", { hasText: /^my locker$/ }).first()).toBeAttached();
  });
});
