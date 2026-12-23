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

  // The hint over the room is the home page's largest text: added only once
  // the room was up, it held phones' Largest Contentful Paint back until then.
  test("the home page's hint is in its HTML, shown before the room is up", async ({ request, page, isMobile }) => {
    const html = await (await request.get("")).text();
    expect(html).toContain("Tap anything · Drag to look around");
    if (!isMobile) return; // desktops get the team sheet instead
    await page.route(/\.js(\?|$)/, (route) => route.abort());
    await page.goto("");
    // (worded for the pointer: click, tap, or tap-and-drag upright)
    await expect(page.locator("p", { hasText: /anything in the room|Tap anything/ }).first()).toBeVisible();
  });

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

const toSimple = (page: Page) => page.getByRole("link", { name: /^(Quick portfolio view|Quick view)/ }).filter({ visible: true }).first();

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

  // A post opened from a link (a shared post) is read on its own, over its
  // still: the room's 3 MB waits until the reader leaves the posts.
  test("landing on a blog post doesn't start the room; the board does", async ({ page }) => {
    const roomFiles: string[] = [];
    page.on("request", (r) => {
      if (/\/(models|lightmaps|textures)\//.test(r.url())) roomFiles.push(r.url());
    });
    test.slow(); // the room loads on the way to the board
    await page.goto("blog/thinking-reed/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    // (once the post has hydrated: it takes the keyboard)
    await expect.poll(() => page.evaluate(() => document.activeElement !== document.body)).toBe(true);
    await page.waitForTimeout(3000); // past the 2.5 s the room otherwise waits at most
    await expect(page.locator("[data-room] canvas")).toHaveCount(0);
    expect(roomFiles).toEqual([]);
    // the post's still behind it, with no loader over it
    await expect(page.locator("[data-backdrop] img")).toBeAttached();
    await expect(page.getByRole("status")).not.toBeVisible();
    // and the way back to the board starts it
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/blog\/?$/);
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

test.describe("a deep link's first screen", () => {
  test("has the card, the still's placeholder and the loader before any code has run", async ({ page }) => {
    await page.route(/\.js(\?|$)/, (route) => route.abort());
    await page.goto("about/");
    // the card is there as it lands, not waiting for a camera move
    const card = page.locator("[data-focus-card]");
    await expect(card.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(card).toHaveCSS("opacity", "1");
    // a blurred copy of the still, inline, so the first paint is never a dark screen
    const ph = page.locator('[data-still-ph="about"]');
    expect(await ph.evaluate((el) => getComputedStyle(el).backgroundImage)).toMatch(/^url\("data:image\/webp;base64,/);
    // and the picture itself, asked for first
    expect(await page.locator("[data-backdrop] img").getAttribute("fetchpriority")).toBe("high");
  });

  test("Escape and Back to the room work while the room is still loading", async ({ page }) => {
    await page.goto("about/");
    await expect(page.locator("[data-focus-card]").getByRole("heading", { level: 1 })).toBeVisible();
    const loader = page.locator("[data-room] > div", { hasText: /Loading the room/ });
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(ROOM);
    await page.goto("contact/");
    await page.getByRole("link", { name: "Back to the room" }).last().click();
    await expect(page).toHaveURL(ROOM);
    await expect(loader).toBeAttached();
  });
});

test.describe("an unknown address", () => {
  test("stands its card on the overview's still, without starting the room; Back to the room brings it up", async ({ page }) => {
    const roomFiles: string[] = [];
    page.on("request", (r) => {
      if (/\/(models|lightmaps|textures)\//.test(r.url())) roomFiles.push(r.url());
    });
    await page.goto("no-such-page/");
    await expect(page.getByRole("heading", { level: 1, name: "This page isn't here" })).toBeVisible();
    await expect(page.locator("[data-backdrop] img")).toHaveAttribute("src", /-home\.webp/);
    await expect(page.locator("[data-room] > div", { hasText: /Loading the room/ })).toHaveAttribute("aria-hidden", "true");
    await page.waitForTimeout(1500);
    await expect(page.locator("canvas")).toHaveCount(0);
    expect(roomFiles).toEqual([]);
    await page.getByRole("link", { name: "Back to the room" }).last().click();
    await expect(page).toHaveURL(ROOM);
    await waitForRoom(page);
    await expect(page.locator("[data-room] canvas, [data-still-room]").first()).toBeVisible();
  });
});

test.describe("when the live room doesn't come up", () => {
  test.skip(({ browserName }) => browserName !== "chromium", "WEBGL_lose_context, and one engine is enough for the logic");

  test("a lost WebGL context mid-load leaves the still and a way to try again, and keeps the choice", async ({ page }) => {
    test.slow(); // the room loads again at the end
    await page.addInitScript(() => {
      // lose the room's context (not the probe's, which isn't in the page) soon after it's made
      const get = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        const ctx = (get as (...a: unknown[]) => unknown).call(this, type, ...rest) as WebGLRenderingContext | null;
        const w = window as unknown as { __lost?: boolean };
        if (/webgl/.test(type) && this.isConnected && ctx && !w.__lost) {
          w.__lost = true;
          setTimeout(() => ctx.getExtension("WEBGL_lose_context")?.loseContext(), 300);
        }
        return ctx;
      } as typeof get;
    });
    await page.goto("about/");
    const note = page.locator("[data-room-fallback]");
    await expect(note).toContainText("lost its graphics");
    await expect(page.locator("[data-still-room] img")).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    await waitForRoom(page); // the loader's gone, not left up for good
    await expect(page.locator("[data-focus-card]").getByRole("heading", { level: 1 })).toBeVisible();
    // only the quick view forgets the live room
    expect(await page.evaluate(() => localStorage.getItem("room:3d"))).toBe("1");
    await note.getByRole("button", { name: /Try the live room again/ }).click();
    await expect(note).toHaveCount(0);
    await waitForRoom(page);
    await expect(page.locator("[data-room] canvas")).toBeVisible();
  });

  test("a live room that never comes up gives way to the still", async ({ page }) => {
    // the room's code never arrives; a short patience stands in for the real minute
    await page.addInitScript(() => localStorage.setItem("room:patience", "3"));
    await page.route(/\/_next\/static\/chunks\/.*\.js/, async (route) => {
      const res = await route.fetch();
      const body = await res.text();
      // hold back only the room's own code (three.js lives there)
      if (body.includes("WebGLRenderer")) return; // never answered
      await route.fulfill({ response: res, body });
    });
    await page.goto("");
    const note = page.locator("[data-room-fallback]");
    await expect(note).toContainText("taking too long", { timeout: 30_000 });
    await expect(page.locator("[data-still-room]").getByRole("link", { name: /^About/ })).toHaveCount(1);
    expect(await page.evaluate(() => localStorage.getItem("room:3d"))).toBe("1");
  });
});
