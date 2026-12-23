import { expect, type Page } from "@playwright/test";

/** Waits until the 3D room has drawn and the loading screen has faded away. */
export async function waitForRoom(page: Page) {
  await expect(page.locator('div[aria-hidden="true"]', { hasText: /Loading the room|taking longer/ })).toBeAttached({
    timeout: 75_000,
  });
}

/**
 * Waits until the page has drawn `n` more frames, and at least `ms`. On a busy
 * GPU-less machine a frame can take longer than a short timeout, and two looks
 * at a label with no frame between them read as "settled" mid-move: a drag on
 * a phone then seemed to do nothing at all.
 */
export async function afterFrames(page: Page, n = 2, ms = 250) {
  await Promise.all([
    page.evaluate(
      (n) =>
        new Promise<void>((done) => {
          const step = (left: number) => (left ? requestAnimationFrame(() => step(left - 1)) : done());
          step(n);
        }),
      n,
    ),
    page.waitForTimeout(ms),
  ]);
}

/**
 * The on-screen point of a 3D object, found from its hover label. Every
 * clickable object has a label (hidden until hover) with an arrow pointing
 * straight down at it, so just below the arrow's tip is the object itself.
 * Waits for the label to stop moving, so the camera has finished its move.
 */
export async function objectPoint(page: Page, label: string) {
  const note = page.locator("span", { hasText: new RegExp(`^${label}$`) }).first();
  await expect(note).toBeAttached();
  // The overview camera drifts very slowly (a broadcast-camera feel), so
  // "settled" means moving less than a few pixels between checks, with frames
  // drawn between them.
  let last: { x: number; y: number } | null = null;
  for (let i = 0; i < 40; i++) {
    const box = await note.boundingBox();
    if (box && last && Math.abs(box.x - last.x) < 3 && Math.abs(box.y - last.y) < 3) {
      // span, then a 2px gap and the 28px arrow; aim a little past its tip
      return { x: box.x + box.width / 2, y: box.y + box.height + 2 + 28 + 14 };
    }
    last = box ? { x: box.x, y: box.y } : null;
    await afterFrames(page);
  }
  throw new Error(`label "${label}" never settled`);
}

/** Clicks a 3D object in the room by its hover label. */
export async function clickObject(page: Page, label: string) {
  const { x, y } = await objectPoint(page, label);
  await page.mouse.move(x, y);
  await page.mouse.click(x, y);
}

/** Collects page errors so a test can assert none happened. */
export function trackErrors(page: Page) {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  return errors;
}
