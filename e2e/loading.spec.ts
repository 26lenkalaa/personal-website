import { expect, type Page, test } from "@playwright/test";
import manifest from "../public/stills/manifest.json";
import { trackErrors, waitForRoom } from "./helpers";

// How loading feels: the room's picture from the first paint (never a blank
// dark screen while the code arrives), the room kept, paused, behind the
// simple view so coming back is instant, and the simple view never starting it.

const ROOM = /\/personal-website\/?$/;

const still = (set: "desktop" | "phone", key: string) => {
  const sets = manifest.sets as Record<string, { images: Record<string, string> }>;
  return `/stills/${sets[set].images[key]}?v=${manifest.v}`;
};

test.describe("the first paint", () => {
  for (const [path, key] of [
    ["", "home"],
    ["about/", "about"],
    ["resume/", "resume"],
    ["blog/thinking-reed/", "blog"],
  ]) {
    test(`/${path} has its station's picture in the page's HTML`, async ({ request }) => {
      const html = await (await request.get(path)).text();
      // both shapes: the browser picks one by the screen's, before any code runs
      expect(html).toContain(still("desktop", key));
      expect(html).toContain(still("phone", key));
    });
  }

  test("a deep link shows its picture before the page's code has run", async ({ page, isMobile }) => {
    // no code at all: what's on screen is the page's HTML alone
    await page.route(/\.js(\?|$)/, (route) => route.abort());
    await page.goto("about/");
    const img = page.locator("[data-backdrop] img");
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0), { timeout: 10_000 }).toBe(true);
    // the one shaped for the screen
    expect(await img.evaluate((el: HTMLImageElement) => el.currentSrc)).toContain(still(isMobile ? "phone" : "desktop", "about"));
    // under the loader, which says what's happening
    await expect(page.getByRole("status")).toHaveText(/Loading the room/);
  });

  test("the simple view's HTML has no room in it", async ({ request }) => {
    const html = await (await request.get("simple/")).text();
    expect(html).not.toContain("/stills/");
    expect(html).not.toContain("Loading the room");
  });
});

/** Counts the room's WebGL draw calls, so a test can tell whether it's drawing. */
async function countDraws(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __draws: number };
    w.__draws = 0;
    for (const proto of [WebGL2RenderingContext.prototype, WebGLRenderingContext.prototype] as unknown as Record<string, (...a: unknown[]) => unknown>[]) {
      for (const name of ["drawArrays", "drawElements", "drawArraysInstanced", "drawElementsInstanced"]) {
        const fn = proto[name];
        if (!fn) continue;
        proto[name] = function (this: unknown, ...args: unknown[]) {
          w.__draws++;
          return fn.apply(this, args);
        };
      }
    }
  });
  return () => page.evaluate(() => (window as unknown as { __draws: number }).__draws);
}

const toSimple = (page: Page) => page.getByRole("link", { name: /^(Quick portfolio view|Simple view)/ }).filter({ visible: true }).first();

test.describe("the simple view and back", () => {
  test("landing on the simple view doesn't start the room", async ({ page }) => {
    const roomFiles: string[] = [];
    page.on("request", (r) => {
      if (/\/(models|lightmaps|textures)\//.test(r.url())) roomFiles.push(r.url());
    });
    test.slow(); // the room loads on the way back
    await page.goto("simple/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.waitForTimeout(1500);
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(page.locator("[data-room]")).toHaveCount(0);
    expect(roomFiles).toEqual([]);
    // and the way back starts it
    await page.getByRole("link", { name: /Back to the 3D room/ }).click();
    await expect(page).toHaveURL(ROOM);
    await waitForRoom(page);
    await expect(page.locator("[data-room] canvas, [data-still-room]").first()).toBeVisible();
  });

  test("the room waits, paused and out of reach, behind the simple view; coming back is instant", async ({ page }) => {
    test.slow(); // the whole room loads first (drawn in software on CI)
    const errors = trackErrors(page);
    const draws = await countDraws(page);
    await page.goto("");
    await waitForRoom(page);
    const canvas = page.locator("[data-room] canvas");
    await expect(canvas).toBeVisible();
    await expect.poll(draws).toBeGreaterThan(0);
    // (past the room's one-off capture of its reflections, 1.2 s after it's up, which draws on a timer of its own)
    await page.waitForTimeout(2000);

    await toSimple(page).click();
    await expect(page).toHaveURL(/\/simple\/?$/);
    // still there, its size kept, but hidden from sight, the keyboard and screen readers
    const room = page.locator("[data-room]");
    await expect(room).toHaveAttribute("aria-hidden", "true");
    await expect(room).toHaveAttribute("inert", "");
    expect(await room.evaluate((el) => getComputedStyle(el).visibility)).toBe("hidden");
    expect((await canvas.boundingBox())?.width).toBeGreaterThan(0);
    await expect(room.getByRole("link")).toHaveCount(0); // the hotspots' and the loader's links
    // paused: no frames drawn
    await page.waitForTimeout(300);
    const before = await draws();
    await page.waitForTimeout(1200);
    expect(await draws()).toBe(before);

    // back: no loader, the room drawing again at once
    await page.getByRole("link", { name: /Back to the 3D room/ }).click();
    await expect(page).toHaveURL(ROOM);
    const loader = page.locator("[data-room] > div", { hasText: /Loading the room/ });
    for (let i = 0; i < 8; i++) {
      await expect(loader).toHaveAttribute("aria-hidden", "true", { timeout: 1 });
      await page.waitForTimeout(100);
    }
    await expect(room).not.toHaveAttribute("aria-hidden", "true");
    await expect(canvas).toBeVisible();
    await expect.poll(draws, { timeout: 5_000 }).toBeGreaterThan(before);
    expect(errors).toEqual([]);
  });
});
