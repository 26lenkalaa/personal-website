import { expect, test, type Page } from "@playwright/test";
import { stations } from "../src/content/stations";

// A fake standard-layout controller: tests set which buttons are held.
async function plugIn(page: Page) {
  await page.addInitScript(() => {
    const buttons = Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 }));
    const pad = { id: "Xbox Wireless Controller (STANDARD GAMEPAD)", index: 0, connected: true, mapping: "standard", axes: [0, 0, 0, 0], buttons, timestamp: 0 };
    (window as unknown as { __pad: typeof pad }).__pad = pad;
    navigator.getGamepads = () => [pad as unknown as Gamepad];
  });
}
// The site reads the pad once a frame, so a press is held (and the release
// left) for a few drawn frames, not a fixed time: on CI's GPU-less machines a
// frame can take longer than any short delay, and the press went unseen.
const frames = (page: Page, n = 3) =>
  page.evaluate(
    (count) =>
      new Promise<void>((done) => {
        let left = count;
        const step = () => (--left <= 0 ? done() : requestAnimationFrame(step));
        requestAnimationFrame(step);
      }),
    n,
  );
async function tap(page: Page, button: number) {
  await page.evaluate((b) => {
    const pad = (window as unknown as { __pad: { buttons: { pressed: boolean }[] } }).__pad;
    pad.buttons[b].pressed = true;
  }, button);
  await frames(page);
  await page.evaluate((b) => {
    const pad = (window as unknown as { __pad: { buttons: { pressed: boolean }[] } }).__pad;
    pad.buttons[b].pressed = false;
  }, button);
  await frames(page);
}

test("a controller steps through the sections and comes back to the room", async ({ page, isMobile }) => {
  test.skip(isMobile, "controllers are a desktop thing");
  test.slow(); // four camera moves around the room in a row
  await plugIn(page);
  await page.goto("");
  await page.getByRole("link", { name: "Projects" }).first().waitFor();
  // a real browser fires this when the controller wakes; the fake one carries the fake pad
  await page.evaluate(() => {
    const e = new Event("gamepadconnected") as Event & { gamepad: unknown };
    e.gamepad = (window as unknown as { __pad: unknown }).__pad;
    window.dispatchEvent(e);
  });
  await expect(page.getByText(/A open/)).toBeVisible();
  await tap(page, 5); // RB: the first section
  await expect(page).toHaveURL(new RegExp(`${stations[0].href}/?$`));
  await tap(page, 5); // RB: the next one
  await expect(page).toHaveURL(new RegExp(`${stations[1].href}/?$`));
  await tap(page, 1); // B: back to the room
  await expect(page).toHaveURL(/\/personal-website\/?$/);
  // in the room: the d-pad picks a section, A opens it
  await tap(page, 15);
  await tap(page, 0);
  await expect(page).toHaveURL(new RegExp(`${stations[1].href}/?$`));
});

/** Loads a page with the fake controller connected. */
async function withPad(page: Page, path: string) {
  await plugIn(page);
  await page.goto(path);
  await page.evaluate(() => {
    const e = new Event("gamepadconnected") as Event & { gamepad: unknown };
    e.gamepad = (window as unknown as { __pad: unknown }).__pad;
    window.dispatchEvent(e);
  });
}

test("B closes an enlarged diagram, and the bumpers don't leave the page under it", async ({ page, isMobile }) => {
  test.skip(isMobile, "controllers are a desktop thing");
  await withPad(page, "projects/cvc-spectrum-analysis/");
  await page.getByRole("button", { name: /read more/i }).click();
  await page.getByRole("button", { name: /^Enlarge:/ }).first().click();
  await expect(page.locator("dialog[open]")).toBeVisible();
  await tap(page, 5); // RB, with the diagram open: stays put
  await expect(page).toHaveURL(/\/projects\/cvc-spectrum-analysis\/?$/);
  await tap(page, 1); // B: closes it
  await expect(page.locator("dialog[open]")).toHaveCount(0);
  await expect(page).toHaveURL(/\/projects\/cvc-spectrum-analysis\/?$/);
});

test("on a blog post and the simple view, B is still the way back", async ({ page, isMobile }) => {
  test.skip(isMobile, "controllers are a desktop thing");
  await withPad(page, "blog/thinking-reed/");
  await expect(page.getByText(/B back/)).toBeVisible();
  await tap(page, 1);
  await expect(page).toHaveURL(/\/blog\/?$/);
  await withPad(page, "simple/");
  await tap(page, 1);
  await expect(page).toHaveURL(/\/personal-website\/?$/);
});
