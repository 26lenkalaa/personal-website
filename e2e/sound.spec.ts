import { expect, test } from "@playwright/test";

test("sound toggle is off by default and makes no audio context until clicked", async ({ page }) => {
  await page.addInitScript(() => {
    const w = window as unknown as { __ctx: number; AudioContext: typeof AudioContext };
    w.__ctx = 0;
    const Real = w.AudioContext;
    w.AudioContext = class extends Real {
      constructor(...a: ConstructorParameters<typeof AudioContext>) {
        super(...a);
        w.__ctx++;
      }
    };
  });
  await page.goto("");
  const toggle = page.getByRole("button", { name: /^Sound (on|off)$/ });
  await expect(toggle).toBeVisible({ timeout: 30_000 });
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
  await expect(toggle).toHaveText("Sound off");
  expect(await page.evaluate(() => (window as unknown as { __ctx: number }).__ctx)).toBe(0);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "true");
  await expect(toggle).toHaveText("Sound on");
  expect(await page.evaluate(() => (window as unknown as { __ctx: number }).__ctx)).toBe(1);

  await toggle.click();
  await expect(toggle).toHaveAttribute("aria-pressed", "false");
});
