import { expect, test } from "@playwright/test";
import { waitForRoom } from "./helpers";

// Without a GPU the page's frames are drawn on the CPU too, in turns with the
// room's, and the loading ball's bounce took most of those turns while the
// room built and drew its first frame (about ten times slower). The ball rests
// until the room drawn in software has drawn. (With a GPU it keeps bouncing;
// Playwright's own headless Chrome draws WebGL in software, so that isn't tested here.)

const animation = (page: import("@playwright/test").Page) =>
  page.locator('[data-room] [style*="bounce-ball"]').evaluate((el) => getComputedStyle(el).animationName);

test("in software the ball rests until the room has drawn, then the page is unmarked", async ({ page, browserName }) => {
  test.skip(browserName !== "chromium", "?gl=software is about Chrome's software WebGL; one engine is enough");
  // the models held back a moment, so the warm-up lasts long enough to look at even on a fast machine
  await page.route(/\.glb(\?|$)/, async (route) => {
    await new Promise((r) => setTimeout(r, 2500));
    await route.continue();
  });
  await page.goto("?gl=software&room=3d");
  await expect(page.locator("html")).toHaveAttribute("data-room-warmup", "", { timeout: 30_000 });
  expect(await animation(page)).toBe("none");
  await waitForRoom(page);
  await expect(page.locator("html")).not.toHaveAttribute("data-room-warmup");
  // the room has drawn under the loader: the canvas is up and the frame loop running
  await expect(page.locator("[data-room] canvas")).toBeVisible();
});
