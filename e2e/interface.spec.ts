import { expect, type Page, test } from "@playwright/test";
import { posts } from "../src/content/posts";
import { projects } from "../src/content/projects";
import { clickObject, objectPoint, waitForRoom } from "./helpers";

const ROOM = /\/personal-website\/?$/;

/** The hover labels showing right now (each label marks itself while it shows). */
const shownLabels = (page: Page) => page.locator("[data-label-shown]");

/**
 * Moves the mouse onto an object, from its label's arrow tip down onto it,
 * until its label shows. (Where the tip lands on the object varies a little
 * with the browser's fonts and how far the camera has settled.)
 */
async function hoverUntilLabelled(page: Page, name: string) {
  await expect
    .poll(
      async () => {
        // found afresh each time: on a slow machine the camera may still be arriving
        const point = await objectPoint(page, name);
        for (const dy of [0, 14, 28, 42]) {
          await page.mouse.move(point.x - 3, point.y + dy);
          await page.mouse.move(point.x, point.y + dy + 1);
          await page.waitForTimeout(120);
          if ((await shownLabels(page).count()) > 0) break;
        }
        return shownLabels(page).allTextContents();
      },
      // generous: in a full parallel run on a busy machine the room draws
      // slowly, and 30 s once ran out before the label showed
      { timeout: 60_000 },
    )
    .toEqual([name]);
}

test.describe("Escape", () => {
  // Clicking objects in the 3D room is checked on desktop; phones tap the link bar.
  test.skip(({ isMobile }) => isMobile, "desktop only");

  test("after clicking an object in the room, Escape goes back to the room", async ({ page }) => {
    await page.goto("");
    await waitForRoom(page);
    await clickObject(page, "my locker");
    await expect(page).toHaveURL(/\/about\/?$/);
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(ROOM);
  });

  test("after clicking a trophy, Escape goes back through the cabinet to the room", async ({ page }) => {
    test.slow(); // two camera moves and the room's overview in between
    await page.goto("");
    await waitForRoom(page);
    await clickObject(page, projects[1].title);
    await expect(page).toHaveURL(new RegExp(`/projects/${projects[1].slug}/?$`));
    await expect(page.getByRole("heading", { level: 1, name: projects[1].title })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/projects\/?$/);
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(ROOM);
  });

  // The page an object opens may still be loading when Escape is pressed (a
  // first visit on a slow connection). It used to open anyway, a moment after
  // Escape: the room ignored the key, as it was still on the room's page.
  test("pressed while a clicked object's page is still loading, it stays in the room", async ({ page }) => {
    const post = posts[0];
    let held = 0;
    await page.route(
      (url) => url.pathname.includes(`/blog/${post.slug}/`) && url.pathname.endsWith(".txt"),
      async (route) => {
        held++;
        await new Promise((r) => setTimeout(r, 2500));
        await route.continue().catch(() => undefined);
      },
    );
    await page.goto("");
    await waitForRoom(page);
    await clickObject(page, post.title);
    await page.keyboard.press("Escape");
    expect(held).toBeGreaterThan(0); // the page really was still loading
    // well past the delay: still in the room, the post never opened
    await page.waitForTimeout(4000);
    await expect(page).toHaveURL(ROOM);
    await expect(page.getByRole("heading", { level: 1, name: post.title })).toHaveCount(0);
  });

  // A press made while the previous one's page was still coming up used to
  // re-send the same way back, and was lost.
  test("pressed twice quickly on a project, it goes all the way to the room", async ({ page }) => {
    await page.goto(`projects/${projects[2].slug}/`);
    await waitForRoom(page);
    await expect(page.getByRole("heading", { level: 1, name: projects[2].title })).toBeVisible();
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(ROOM);
  });

  test("leaves an expanded card in one press", async ({ page }) => {
    await page.goto("about/");
    await waitForRoom(page);
    await page.getByRole("button", { name: "More about me" }).click();
    await expect(page.getByRole("button", { name: "Show less" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(ROOM);
  });

  test("the arrow keys from the room open the first and the last spot", async ({ page }) => {
    await page.goto("");
    await waitForRoom(page);
    await page.keyboard.press("ArrowLeft");
    await expect(page).toHaveURL(/\/contact\/?$/);
    // the card first: in WebKit a key pressed mid-navigation could land before the page was listening
    await expect(page.getByRole("link", { name: "Back to the room" }).last()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(ROOM);
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(/\/about\/?$/);
  });

  // Alt+arrow (Cmd+arrow on a Mac) is the browser's back and forward: the room
  // answered it too, opening a spot while the browser went elsewhere.
  test("the arrow keys with Alt, Cmd, Ctrl or Shift are left to the browser", async ({ page }) => {
    await page.goto("");
    await waitForRoom(page);
    for (const mod of ["Alt", "Meta", "Control", "Shift"]) await page.keyboard.press(`${mod}+ArrowRight`);
    await page.waitForTimeout(1000);
    await expect(page).toHaveURL(ROOM);
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(/\/about\/?$/);

    // and on a project's card, which flips between projects with the arrows
    await page.goto("projects/tabet/");
    await waitForRoom(page);
    await expect(page.getByRole("link", { name: "Back to the room" }).last()).toBeVisible();
    for (const mod of ["Alt", "Meta", "Control", "Shift"]) await page.keyboard.press(`${mod}+ArrowRight`);
    await page.waitForTimeout(1000);
    await expect(page).toHaveURL(/\/projects\/tabet\/?$/);
    await page.keyboard.press("ArrowRight");
    await expect(page).not.toHaveURL(/\/projects\/tabet\/?$/);
  });

  test("goes back to the room from an unknown address", async ({ page }) => {
    await page.goto("no-such-page/");
    await expect(page.getByRole("heading", { level: 1, name: "This page isn't here" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(ROOM);
  });
});

test.describe("hover labels", () => {
  test.skip(({ isMobile }) => isMobile, "phones have no hover");
  // The camera cuts between views instead of gliding, so objects hold still to
  // be aimed at (the labels' rules don't depend on the glide).
  test.use({ reducedMotion: "reduce" });

  test("show on hover, hide for the keyboard, and never show for another spot", async ({ page }) => {
    test.slow(); // several camera moves
    await page.goto("");
    await waitForRoom(page);
    await hoverUntilLabelled(page, "tactics board");

    // a key press hides it: hover labels are for the pointer
    await page.keyboard.press("ArrowRight");
    await expect(shownLabels(page)).toHaveCount(0);
    await expect(page).toHaveURL(/\/about\/?$/);
    // While one spot is open, the other spots don't label themselves, even
    // when the mouse moves over them.
    for (const [x, y] of [[0.15, 0.3], [0.5, 0.3], [0.35, 0.6], [0.6, 0.5]]) {
      const size = page.viewportSize()!;
      await page.mouse.move(size.width * x, size.height * y, { steps: 4 });
      await page.waitForTimeout(150);
      await expect(shownLabels(page)).toHaveCount(0);
    }

    // back in the room by keyboard, with the mouse resting: nothing left on
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(ROOM);
    await page.waitForTimeout(2500); // the camera's move back
    await expect(shownLabels(page)).toHaveCount(0);
  });

  test("inside a spot, its own items still label themselves", async ({ page }) => {
    await page.goto("projects/");
    await waitForRoom(page);
    await hoverUntilLabelled(page, projects[0].title);
  });

  // The owner's screenshot: the Contact view on a tall window, with TACTICS
  // BOARD drawn over the tunnel wall.
  test.describe("on a tall window", () => {
    // (reduced motion also stops the overview's slow pan across a tall window)
    test.use({ viewport: { width: 1038, height: 1344 } });
    test("the tunnel shows no other spot's label", async ({ page }) => {
      await page.goto("");
      await waitForRoom(page);
      const board = await objectPoint(page, "tactics board");
      await page.mouse.move(board.x, board.y, { steps: 3 });
      // by keyboard to Contact, the mouse left where it was
      await page.keyboard.press("ArrowLeft");
      await expect(page).toHaveURL(/\/contact\/?$/);
      await page.waitForTimeout(2500);
      for (const [x, y] of [[0.5, 0.3], [0.2, 0.5], [0.8, 0.35], [0.5, 0.7]]) {
        await page.mouse.move(1038 * x, 1344 * y, { steps: 4 });
        await page.waitForTimeout(150);
        await expect(shownLabels(page)).toHaveCount(0);
      }
    });
  });
});

test.describe("layout", () => {
  test.skip(({ isMobile }) => isMobile, "desktop and tablet sizes");

  for (const [width, height] of [[1280, 800], [1440, 900], [1366, 768], [1280, 680]]) {
    test(`the team sheet fits in the frame at ${width}x${height}, clear of the intro`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("");
      await waitForRoom(page);
      const toggle = page.getByRole("button", { name: "Hide the team sheet" });
      await expect(toggle).toBeVisible();
      // the hardboard, tilted corners and all, once it has slid in and settled
      const board = toggle.locator("..");
      const bottom = async () => {
        const b = await board.boundingBox();
        return b ? b.y + b.height : Infinity;
      };
      await expect.poll(bottom).toBeLessThanOrEqual(height);
      const box = (await board.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      // every row of the sheet is on screen
      await expect(page.getByRole("link", { name: "FWD contact", exact: true })).toBeInViewport({ ratio: 1 });
      // below the intro's last line, its contact links
      const intro = (await page.getByRole("list", { name: "Contact" }).boundingBox())!;
      expect(box.y).toBeGreaterThan(intro.y + intro.height);
    });
  }

  // As a tall sheet it stood over the boot room (the Blog spot) on a laptop
  // screen, hiding the cubbies and half the cork board. Wide and low, it stays
  // on the floor in the bottom part of the frame, with every row still on it.
  for (const [width, height] of [[1280, 800], [1366, 768], [1440, 900]]) {
    test(`the team sheet stays low at ${width}x${height}, clear of the spots above it`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("");
      await waitForRoom(page);
      const board = page.getByRole("button", { name: "Hide the team sheet" }).locator("..");
      await expect.poll(async () => (await board.boundingBox())?.y ?? 0).toBeGreaterThan(height * 0.62);
      for (const name of [`9 ${projects[0].short ?? projects[0].title}`, "FWD contact", "all projects"]) {
        await expect(page.getByRole("link", { name, exact: true })).toBeInViewport({ ratio: 1 });
      }
    });
  }

  // A phone on its side, or a short desktop window: no room for the team sheet
  // beside the intro (it was drawn over the name and links), so the link bar
  // stands in for it.
  for (const [width, height] of [[844, 390], [1280, 560]]) {
    test(`a ${width}x${height} window swaps the team sheet for the link bar`, async ({ page }) => {
      await page.setViewportSize({ width, height });
      await page.goto("");
      await waitForRoom(page);
      await expect(page.getByRole("button", { name: /team sheet/ })).toBeHidden();
      const bar = page.getByRole("navigation").filter({ has: page.getByRole("link", { name: "Resume", exact: true }) });
      await expect(bar).toBeVisible();
      // (a phone on its side has the phones' one-strip intro, without the contact links)
      const intro = (await page.locator("[data-intro]").boundingBox())!;
      const links = (await bar.boundingBox())!;
      expect(links.y).toBeGreaterThan(intro.y + intro.height);
    });
  }

  test("on a short window the card leaves the bottom bar clear", async ({ page }) => {
    await page.setViewportSize({ width: 932, height: 430 });
    await page.goto("about/");
    const next = page.getByRole("link", { name: "Projects", exact: true }).last();
    await expect(next).toBeVisible();
    await page.waitForTimeout(1500); // the card's entrance
    const box = (await next.boundingBox())!;
    // what's at the link's middle is the link itself, not the card over it
    const onTop = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("a")?.textContent ?? "", [box.x + box.width / 2, box.y + box.height / 2]);
    expect(onTop).toContain("Projects");
  });

  test("the intro sits on a solid panel, whatever is behind it", async ({ page }) => {
    await page.goto("");
    const standing = page.getByText("Northeastern Honors · Class of 2030");
    await expect(standing).toBeVisible();
    // the opacity of the first background behind the text
    const alpha = await standing.evaluate((el) => {
      for (let e: Element | null = el; e; e = e.parentElement) {
        const c = getComputedStyle(e).backgroundColor;
        if (c === "transparent" || c === "rgba(0, 0, 0, 0)") continue;
        const slash = c.match(/\/\s*([\d.]+)(%?)\s*\)/);
        if (slash) return Number(slash[1]) / (slash[2] ? 100 : 1);
        const rgba = c.match(/rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\)/);
        return rgba ? Number(rgba[1]) : 1;
      }
      return 0;
    });
    expect(alpha).toBeGreaterThanOrEqual(0.85);
  });

  // With a controller connected, its hint strip sat over an opened card's
  // footer, hiding the previous/next arrows.
  test("a controller's hints stay clear of an opened card", async ({ page }) => {
    await page.addInitScript(() => {
      const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
      const pad = { id: "Xbox Wireless Controller (STANDARD GAMEPAD)", index: 0, connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons, timestamp: 0 };
      navigator.getGamepads = () => [pad as unknown as Gamepad];
    });
    for (const [width, height] of [[1440, 900], [1280, 800], [1366, 768]]) {
      await page.setViewportSize({ width, height });
      await page.goto(`projects/${projects[0].slug}/`);
      await page.getByRole("button", { name: /read more/i }).click();
      const hint = page.getByText(/sections · ◀ ▶ items/).locator("..");
      await expect(hint).toBeVisible();
      await page.waitForTimeout(900); // the card opening out
      const h = (await hint.boundingBox())!;
      const card = (await page.locator("[data-focus-card]").boundingBox())!;
      const apart = h.x + h.width <= card.x || card.x + card.width <= h.x || h.y + h.height <= card.y || card.y + card.height <= h.y;
      expect(apart, `hint and card overlap at ${width}x${height}`).toBe(true);
    }
  });

  test("on a portrait tablet the card sits below the object; on a landscape screen, beside it", async ({ page }) => {
    await page.setViewportSize({ width: 768, height: 1024 });
    await page.goto("resume/");
    const card = page.locator("section").filter({ has: page.getByRole("heading", { level: 1 }) });
    await expect(card).toBeVisible();
    await page.waitForTimeout(1500); // its entrance
    let box = (await card.boundingBox())!;
    expect(box.y).toBeGreaterThan(1024 * 0.4); // in the lower part
    expect(box.width).toBeGreaterThanOrEqual(560);

    await page.setViewportSize({ width: 1280, height: 800 });
    await page.waitForTimeout(800);
    box = (await card.boundingBox())!;
    expect(box.x).toBeGreaterThan(1280 * 0.6); // on the right
    expect(box.width).toBeLessThan(400);
  });
});
