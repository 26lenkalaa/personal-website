import { expect, test, type Page } from "@playwright/test";

// The few things that have to be true of this site: it loads, its links work,
// and it can be read, on a desktop and on a phone.

const SECTIONS = ["About", "Projects", "Writing", "Contact"];

test("the page loads cleanly, and its four links reach their sections", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  await page.goto("");
  await expect(page.getByRole("heading", { level: 1, name: "Abhinav Lenkala" })).toBeVisible();
  const menu = page.getByRole("navigation", { name: "Sections" }).getByRole("link");
  await expect(menu).toHaveText(SECTIONS);
  for (const name of SECTIONS) {
    await menu.filter({ hasText: name }).click();
    await expect(page.getByRole("heading", { level: 2, name })).toBeInViewport();
  }
  expect(errors).toEqual([]);
});

test("every link and file on the site is there, and old addresses lead home", async ({ page, request }) => {
  const own = async (path: string) => {
    await page.goto(path);
    return page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("a[href], img[src], link[href]")]
        .map((el) => (el as HTMLAnchorElement).href || (el as HTMLImageElement).src)
        .filter((url) => url.startsWith(location.origin)),
    );
  };
  const urls = new Set([...(await own("")), ...(await own("blog/thinking-reed/"))].map((u) => u.split("#")[0]));
  for (const url of urls) expect((await request.get(url)).status(), url).toBe(200);
  const resume = await request.get("resume.pdf");
  expect(resume.headers()["content-type"]).toContain("application/pdf");

  // my resume links to /simple/, and people may have links to the old pages
  await page.goto("simple/");
  await expect(page.getByRole("heading", { level: 1, name: "Abhinav Lenkala" })).toBeVisible();
  await page.goto("projects/tabet/");
  await expect(page).toHaveURL(/\/personal-website\/#tabet$/);
  await expect(page.getByRole("heading", { name: "TaBet" })).toBeInViewport();
});

/** Text that's too small (under 16px) or too faint (under WCAG AAA's 7:1) on the black page. */
function hardToRead(page: Page) {
  return page.evaluate(() => {
    const cx = document.createElement("canvas").getContext("2d", { willReadFrequently: true })!;
    const lum = (colour: string) => {
      cx.fillStyle = "#000";
      cx.fillRect(0, 0, 1, 1);
      cx.fillStyle = colour;
      cx.fillRect(0, 0, 1, 1);
      const [r, g, b] = [...cx.getImageData(0, 0, 1, 1).data].map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const bad: string[] = [];
    const words = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    while (words.nextNode()) {
      const el = words.currentNode.parentElement!;
      const text = words.currentNode.textContent!.trim();
      if (!text || !el.getClientRects().length) continue;
      const { color, fontSize } = getComputedStyle(el);
      const ratio = (lum(color) + 0.05) / 0.05;
      if (ratio < 7 || parseFloat(fontSize) < 16) bad.push(`${ratio.toFixed(1)}:1 at ${fontSize}: "${text.slice(0, 40)}"`);
    }
    return bad;
  });
}

test("everything can be read, with nothing cut off sideways", async ({ page }) => {
  for (const path of ["", "blog/thinking-reed/"]) {
    await page.goto(path);
    for (const more of await page.locator("details summary").all()) await more.click();
    expect(await hardToRead(page)).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBeLessThanOrEqual(0);
  }
});
