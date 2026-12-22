import { expect, test } from "@playwright/test";
import manifest from "../public/stills/manifest.json";
import { trackErrors, waitForRoom } from "./helpers";

// What a visitor without a GPU gets: a pre-rendered still of the room, with a
// link on each station. These tests clear the "force the live room" setting
// that the rest of the suite uses, and run on software WebGL (SwiftShader), as
// CI does; with a real GPU, ?room=still isn't a thing, so they skip.
test.use({ storageState: { cookies: [], origins: [] } });

const stations = [
  { name: /^About/, path: /\/about\/?$/ },
  { name: /^Projects/, path: /\/projects\/?$/ },
  { name: /^Resume/, path: /\/resume\/?$/ },
  { name: /^Blog/, path: /\/blog\/?$/ },
  { name: /^Contact/, path: /\/contact\/?$/ },
];

test.describe("the still room (no GPU)", () => {
  test.beforeEach(async ({ page }, info) => {
    const soft = !!(process.env.CI || process.env.SOFTWARE_GL);
    test.skip(!soft || !info.project.name.match(/chromium|android/), "needs software WebGL (SOFTWARE_GL=1)");
    void page;
  });

  test("shows the picture, not the 3D room, with a link on each station", async ({ page, isMobile }) => {
    const errors = trackErrors(page);
    await page.goto("");
    const room = page.locator("[data-still-room]");
    await expect(room.locator("img")).toBeVisible();
    await expect(page.locator("canvas")).toHaveCount(0);
    await expect(room.getByRole("button", { name: "Load the 3D room anyway" })).toBeVisible();
    // Every link is there for assistive tech; on a desktop each is also on screen.
    for (const s of stations) await expect(room.getByRole("link", { name: s.name })).toHaveCount(1);
    if (!isMobile) for (const s of stations) await expect(room.getByRole("link", { name: s.name })).toBeVisible();
    expect(errors).toEqual([]);
  });

  test("the links sit on the picture as it resizes", async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop sizes");
    await page.goto("");
    const link = page.locator("[data-still-room]").getByRole("link", { name: /^About/ });
    await expect(link).toBeVisible();
    const x = async () => {
      const b = (await link.boundingBox())!;
      return b.x + b.width / 2;
    };
    // Where the locker's spot lands with object-fit: cover, for each window shape.
    const spot = manifest.sets.desktop.spots.about;
    const { w: iw, h: ih } = manifest.sets.desktop;
    for (const [w, h] of [[1280, 800], [1000, 800], [1600, 500]]) {
      await page.setViewportSize({ width: w, height: h });
      const scale = Math.max(w / iw, h / ih);
      const want = (w - iw * scale) / 2 + spot.x * iw * scale;
      await expect.poll(x, { timeout: 10_000 }).toBeCloseTo(want, -1);
    }
  });

  test("a hotspot opens its station, with the close-up still behind the card", async ({ page, isMobile }) => {
    test.skip(isMobile, "phones show only part of the room; the bottom bar links are tested elsewhere");
    for (const s of stations) {
      await page.goto("");
      await page.locator("[data-still-room]").getByRole("link", { name: s.name }).click();
      await expect(page).toHaveURL(s.path);
      const src = await page.locator("[data-still-room] img").getAttribute("src");
      expect(src).not.toMatch(/-home\.webp/);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      // the station's own page has no overview links over the close-up
      await expect(page.locator("[data-still-room]").getByRole("link")).toHaveCount(0);
    }
  });

  test("Load the 3D room anyway starts the live room", async ({ page }) => {
    await page.goto("");
    await page.locator("[data-still-room]").getByRole("button", { name: "Load the 3D room anyway" }).click();
    await expect(page.locator("[data-still-room]")).toHaveCount(0);
    await waitForRoom(page);
    await expect(page.locator("canvas")).toBeVisible();
  });

  test("?room=3d skips the still", async ({ page }) => {
    await page.goto("?room=3d");
    await waitForRoom(page);
    await expect(page.locator("canvas")).toBeVisible();
    await expect(page.locator("[data-still-room]")).toHaveCount(0);
  });
});
