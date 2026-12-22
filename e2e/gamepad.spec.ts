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
async function tap(page: Page, button: number) {
  await page.evaluate((b) => {
    const pad = (window as unknown as { __pad: { buttons: { pressed: boolean }[] } }).__pad;
    pad.buttons[b].pressed = true;
  }, button);
  await page.waitForTimeout(150);
  await page.evaluate((b) => {
    const pad = (window as unknown as { __pad: { buttons: { pressed: boolean }[] } }).__pad;
    pad.buttons[b].pressed = false;
  }, button);
  await page.waitForTimeout(150);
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
