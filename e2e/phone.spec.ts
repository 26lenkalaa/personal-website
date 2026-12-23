import { expect, test, type Locator, type Page } from "@playwright/test";
import { projects } from "../src/content/projects";
import { objectPoint, waitForRoom } from "./helpers";

// A phone, held upright and on its side, used with a finger: the room is
// framed for the screen and looked around by dragging, every control is a
// thumb's size, and the card sits low enough to leave the room in view.

test.skip(({ isMobile }) => !isMobile, "phones only");

/**
 * A finger dragging sideways across the room, from (x, y) by dx, then held
 * still before it lifts (so it doesn't glide on). Sent as pointer events
 * from a touch, which both engines take the same way.
 */
async function drag(page: Page, x: number, y: number, dx: number) {
  await page.evaluate(
    async ([x, y, dx]) => {
      const canvas = document.querySelector("[data-room] canvas")!;
      const fire = (type: string, cx: number) =>
        canvas.dispatchEvent(
          new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: "touch", isPrimary: true, clientX: cx, clientY: y, buttons: type === "pointerup" ? 0 : 1 }),
        );
      const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
      fire("pointerdown", x);
      for (let i = 1; i <= 10; i++) {
        await wait(20);
        fire("pointermove", x + (dx * i) / 10);
      }
      await wait(150);
      fire("pointerup", x + dx);
    },
    [x, y, dx],
  );
}

/** Whether a box is at least a thumb's size (44px) both ways. */
async function thumbSized(target: Locator) {
  const box = (await target.boundingBox())!;
  expect(box.height, `${await target.textContent()} height`).toBeGreaterThanOrEqual(44);
  expect(box.width, `${await target.textContent()} width`).toBeGreaterThanOrEqual(44);
}

/** The card, once it has slid in and settled. */
async function settledCard(page: Page) {
  const card = page.locator("[data-focus-card]");
  await expect(card).toHaveCSS("opacity", "1");
  let last = -1;
  await expect
    .poll(async () => {
      const before = last;
      last = (await card.boundingBox())?.y ?? -1;
      await page.waitForTimeout(200);
      return Math.abs(last - before) < 1;
    })
    .toBe(true);
  return card;
}

test.describe("upright", () => {
  test("the room starts on my locker, and a drag looks along it without opening anything", async ({ page }) => {
    await page.goto("");
    await waitForRoom(page);
    const width = page.viewportSize()!.width;
    const start = await objectPoint(page, "my locker");
    expect(Math.abs(start.x - width / 2), "my locker is in the middle").toBeLessThan(width * 0.15);

    // the room follows the finger
    await drag(page, width * 0.7, 420, -120);
    const moved = await objectPoint(page, "my locker");
    expect(moved.x).toBeGreaterThan(start.x - 120 - 15);
    expect(moved.x).toBeLessThan(start.x - 120 + 15);

    // and goes as far as the tactics board at the right-hand end, no further
    for (let i = 0; i < 6; i++) await drag(page, width * 0.9, 420, -width * 0.8);
    const board = await objectPoint(page, "tactics board");
    expect(board.x).toBeGreaterThan(0);
    expect(board.x).toBeLessThan(width);
    await expect(page).toHaveURL(/\/personal-website\/?$/);

    // and back the other way to the tunnel and the boot room at the left-hand end
    for (let i = 0; i < 8; i++) await drag(page, width * 0.1, 420, width * 0.8);
    for (const label of ["the tunnel", "the boot room"]) {
      const { x } = await objectPoint(page, label);
      expect(x, label).toBeGreaterThan(0);
      expect(x, label).toBeLessThan(width);
    }
    await expect(page).toHaveURL(/\/personal-website\/?$/);
  });

  test("a tap on an object opens it", async ({ page }) => {
    await page.goto("");
    await waitForRoom(page);
    // on my shirt, under its label (the label floats high, over the motto)
    const { x } = await objectPoint(page, "my locker");
    await page.touchscreen.tap(x, page.viewportSize()!.height * 0.45);
    await expect(page).toHaveURL(/\/about\/?$/);
  });

  test("a real swipe across an object doesn't open it", async ({ page, browserName }) => {
    test.skip(browserName !== "chromium", "touches are sent through Chrome's own protocol");
    await page.goto("");
    await waitForRoom(page);
    const { x, y } = await objectPoint(page, "my locker");
    const cdp = await page.context().newCDPSession(page);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 8; i++) {
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x - i * 12, y }] });
      await page.waitForTimeout(16);
    }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(800);
    await expect(page).toHaveURL(/\/personal-website\/?$/);
  });

  test("every control is a thumb's size, and the dock sits clear of the bottom edge", async ({ page }) => {
    await page.goto("");
    const height = page.viewportSize()!.height;
    const dock = page.getByRole("navigation", { name: "Sections" });
    await expect(dock).toBeVisible();
    for (const link of await dock.getByRole("link").all()) await thumbSized(link);
    const bar = (await dock.boundingBox())!;
    expect(bar.y + bar.height).toBeLessThanOrEqual(height - 12);
    await thumbSized(page.locator("[data-intro]").getByRole("link", { name: "Quick view", exact: true }));
    await thumbSized(page.getByRole("button", { name: /^Sound (on|off)$/ }));

    await page.goto(`projects/${projects[0].slug}/`);
    const card = await settledCard(page);
    await thumbSized(page.getByRole("link", { name: "Back to the room" }).first());
    await thumbSized(card.getByRole("link", { name: "Back to the cabinet" }));
    await thumbSized(card.getByRole("button", { name: /read more/i }));
    await thumbSized(card.getByRole("link", { name: /^Next project/ }));
    await thumbSized(card.getByRole("link", { name: /^Previous project/ }));
    for (const link of await page.getByRole("navigation", { name: "Sections" }).getByRole("link").all()) await thumbSized(link);
    // the card's own small links (Live site, GitHub), once it's open
    await card.getByRole("button", { name: /read more/i }).click();
    for (const link of await card.locator('a[target="_blank"]').all()) {
      expect((await link.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    }
  });

  test("no double-tap zoom, and the room keeps every touch for itself", async ({ page }) => {
    await page.goto("");
    expect(await page.evaluate(() => getComputedStyle(document.documentElement).touchAction)).toBe("manipulation");
    expect(await page.evaluate(() => getComputedStyle(document.querySelector("[data-room]")!).touchAction)).toBe("none");
  });
});

test.describe("a short phone (375x667)", () => {
  test.use({ viewport: { width: 375, height: 667 } });

  test("the card starts low with the trophies in view, opens on a tap or a swipe, and closes again", async ({ page }) => {
    await page.goto(`projects/${projects[0].slug}/`);
    await waitForRoom(page);
    const card = await settledCard(page);
    const closed = (await card.boundingBox())!;
    // it used to leave ~85px of room above it here; now over 200
    expect(closed.y).toBeGreaterThan(667 * 0.4);
    for (const p of projects) {
      const { y } = await objectPoint(page, p.title);
      expect(y, p.title).toBeGreaterThan(60);
      expect(y, p.title).toBeLessThan(closed.y);
    }

    // opened: up to just under the Back button, and it scrolls to its end
    await card.getByRole("button", { name: /read more/i }).click();
    await expect.poll(async () => (await card.boundingBox())!.y).toBeLessThan(130);
    const back = (await page.getByRole("link", { name: "Back to the room" }).first().boundingBox())!;
    expect((await card.boundingBox())!.y).toBeGreaterThan(back.y + back.height);
    const last = card.locator("p").last();
    await last.scrollIntoViewIfNeeded();
    await expect(last).toBeInViewport();

    // closed again
    await card.getByRole("button", { name: "Show less" }).click();
    await expect.poll(async () => (await card.boundingBox())!.y).toBeGreaterThan(667 * 0.4);

    // a swipe up the card's top opens it, a swipe down closes it
    const title = card.getByRole("heading", { level: 1 });
    const swipe = (dy: number) =>
      title.evaluate((el, dy) => {
        const { x, y } = el.getBoundingClientRect();
        const fire = (type: string, cy: number) =>
          el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 9, pointerType: "touch", isPrimary: true, clientX: x + 20, clientY: cy }));
        fire("pointerdown", y + 10);
        fire("pointerup", y + 10 + dy);
      }, dy);
    await swipe(-60);
    await expect.poll(async () => (await card.boundingBox())!.y).toBeLessThan(130);
    await swipe(60);
    await expect.poll(async () => (await card.boundingBox())!.y).toBeGreaterThan(667 * 0.4);
  });

  // (one page each: a room loads with every page, which is slow on CI's GPU-less machines)
  for (const path of ["about/", "projects/", "resume/", "blog/", "contact/"]) {
    test(`the /${path} card fits between the Back button and the dock, and all of it can be read`, async ({ page }) => {
      await page.goto(path);
      const card = await settledCard(page);
      // open it, if there's more than shows
      const button = card.locator("button").last();
      if (await button.count()) await button.click();
      await page.waitForTimeout(500);
      const box = (await card.boundingBox())!;
      const back = (await page.getByRole("link", { name: "Back to the room" }).first().boundingBox())!;
      const dock = (await page.getByRole("navigation", { name: "Sections" }).boundingBox())!;
      expect(box.y).toBeGreaterThanOrEqual(back.y + back.height);
      expect(box.y + box.height).toBeLessThanOrEqual(dock.y);
      // the last line of it can be scrolled into the card and seen
      const last = card.locator("p, li, a").last();
      await last.scrollIntoViewIfNeeded();
      await expect(last).toBeInViewport();
      const line = (await last.boundingBox())!;
      expect(line.y + line.height).toBeLessThanOrEqual(box.y + box.height + 1);
    });
  }
});

test.describe("on its side (844x390)", () => {
  test.use({ viewport: { width: 844, height: 390 } });

  test("the intro is one strip, and the room shows under it", async ({ page }) => {
    await page.goto("");
    const intro = page.locator("[data-intro]");
    await expect(intro).toBeVisible();
    expect((await intro.boundingBox())!.height).toBeLessThan(100);
    await thumbSized(page.locator("[data-intro]").getByRole("link", { name: "Quick view", exact: true }));
    const dock = page.getByRole("navigation", { name: "Sections" });
    for (const link of await dock.getByRole("link").all()) await thumbSized(link);
  });

  for (const path of ["about/", `projects/${projects[0].slug}/`, "resume/"]) {
    test(`the /${path} card stands beside the room, full height, clear of the dock and the corners`, async ({ page }) => {
      await page.goto(path);
      const card = (await (await settledCard(page)).boundingBox())!;
      expect(card.x).toBeGreaterThan(844 * 0.45);
      expect(card.y + card.height).toBeLessThanOrEqual(390);
      // taller than the 190px it was squeezed to, so more than its title shows
      expect(card.height).toBeGreaterThan(280);
      const apart = (b: { x: number; y: number; width: number; height: number }) =>
        b.x + b.width <= card.x || card.x + card.width <= b.x || b.y + b.height <= card.y || card.y + card.height <= b.y;
      for (const other of [
        page.getByRole("navigation", { name: "Sections" }),
        page.getByRole("link", { name: "Back to the room" }).first(),
        page.getByRole("button", { name: /^Sound (on|off)$/ }),
      ]) {
        expect(apart((await other.boundingBox())!), `${await other.textContent()}`).toBe(true);
      }
    });
  }

  // An unknown address: the 404 card stands on the right as a spot's does, and
  // the link bar keeps to the bottom-left corner. (Centred, as in the
  // overview, the card hid its Blog and Contact links.)
  test("a not-found page's card leaves the whole link bar in view", async ({ page }) => {
    await page.goto("no-such-page/");
    const card = (await (await settledCard(page)).boundingBox())!;
    const bar = page.getByRole("navigation", { name: "Sections" });
    for (const link of await bar.getByRole("link").all()) {
      const box = (await link.boundingBox())!;
      expect(box.x + box.width, `${await link.textContent()} clear of the card`).toBeLessThanOrEqual(card.x);
    }
  });
});
