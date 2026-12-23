import { expect, test, type Page } from "@playwright/test";
import { projects } from "../src/content/projects";
import { waitForRoom } from "./helpers";

// Everyone gets in: with low vision, with the keyboard alone, without
// JavaScript, without WebGL, and with storage blocked.

/**
 * Text on a light surface (the cards, the post, the simple view) whose
 * contrast with what's behind it is under WCAG AA: 4.5:1, or 3:1 for large
 * text (24px, or 18.66px bold). Colours with transparency are blended onto
 * the backgrounds behind them, as the browser draws them.
 */
function lowContrast(page: Page) {
  return page.evaluate(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 1;
    const cx = canvas.getContext("2d", { willReadFrequently: true })!;
    type RGBA = { r: number; g: number; b: number; a: number };
    const parse = (c: string): RGBA => {
      cx.clearRect(0, 0, 1, 1);
      cx.fillStyle = "rgba(0,0,0,0)";
      cx.fillStyle = c;
      cx.fillRect(0, 0, 1, 1);
      const d = cx.getImageData(0, 0, 1, 1).data;
      return { r: d[0], g: d[1], b: d[2], a: d[3] / 255 };
    };
    const over = (fg: RGBA, bg: RGBA): RGBA => ({
      r: fg.r * fg.a + bg.r * (1 - fg.a),
      g: fg.g * fg.a + bg.g * (1 - fg.a),
      b: fg.b * fg.a + bg.b * (1 - fg.a),
      a: 1,
    });
    const lum = ({ r, g, b }: RGBA) => {
      const f = (v: number) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
      return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
    };
    // the solid colour behind an element: its backgrounds, blended down to the first opaque one
    const behind = (el: Element) => {
      const layers: RGBA[] = [];
      for (let e: Element | null = el; e; e = e.parentElement) {
        const c = parse(getComputedStyle(e).backgroundColor);
        if (c.a > 0) layers.push(c);
        if (c.a >= 0.99) break;
      }
      let bg = { r: 255, g: 255, b: 255, a: 1 };
      for (const c of layers.reverse()) bg = over(c, bg);
      return bg;
    };
    const failing: string[] = [];
    const surfaces = document.querySelectorAll("[data-focus-card], article, .bg-paper");
    for (const surface of surfaces) {
      const walker = document.createTreeWalker(surface, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) {
        const el = walker.currentNode.parentElement;
        const text = walker.currentNode.textContent?.trim();
        if (!el || !text || el.closest("svg, [aria-hidden=true], .sr-only")) continue;
        const style = getComputedStyle(el);
        let opacity = 1;
        for (let e: Element | null = el; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
        const box = el.getBoundingClientRect();
        if (style.visibility === "hidden" || opacity < 0.95 || box.width === 0) continue;
        const bg = behind(el);
        const fg = over(parse(style.color), bg);
        const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a);
        const ratio = (hi + 0.05) / (lo + 0.05);
        const size = parseFloat(style.fontSize);
        const large = size >= 24 || (size >= 18.66 && Number(style.fontWeight) >= 700);
        if (ratio < (large ? 3 : 4.5)) failing.push(`${ratio.toFixed(2)}:1 at ${size}px: "${text.slice(0, 40)}"`);
      }
    }
    return failing;
  });
}

test.describe("contrast", () => {
  const cases: [string, string | null][] = [
    ["resume/", "Full resume"],
    ["about/", "More about me"],
    [`projects/${projects[0].slug}/`, "Read more"],
    ["projects/", null],
    ["blog/", null],
  ];
  for (const [path, more] of cases) {
    test(`every line on the /${path} card is readable (WCAG AA)`, async ({ page }) => {
      await page.goto(path);
      const card = page.locator("[data-focus-card]");
      await expect(card).toHaveCSS("opacity", "1");
      if (more) await page.getByRole("button", { name: more }).click();
      await page.waitForTimeout(600); // the card opening out
      expect(await lowContrast(page)).toEqual([]);
    });
  }

  test("every line of a blog post is readable (WCAG AA)", async ({ page }) => {
    await page.goto("blog/thinking-reed/");
    await expect(page.locator("article")).toHaveCSS("opacity", "1");
    expect(await lowContrast(page)).toEqual([]);
  });

  test("every line of the simple view is readable (WCAG AA)", async ({ page }) => {
    await page.goto("simple/");
    for (const summary of await page.locator("details summary").all()) await summary.click();
    expect(await lowContrast(page)).toEqual([]);
  });
});

test.describe("keyboard", () => {
  test.skip(({ isMobile }) => isMobile, "phones have no Tab key");

  // The card is what a spot's page is about, so it comes right after the way
  // back; the bottom bar (other spots) comes after the card.
  test("on a spot's page, Tab goes from Back to the card, then to the bottom bar", async ({ page, browserName }) => {
    await page.goto(`projects/${projects[0].slug}/`);
    // once the room is up: while it loads, its loader's quick links come first (on
    // GPU-less machines, like CI's, that's long enough for the Tab presses to land there)
    await waitForRoom(page);
    await expect(page.locator("[data-focus-card]")).toHaveCSS("opacity", "1");
    // Safari's Tab skips links unless that's turned on in its settings; Option-Tab always reaches them.
    const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
    const order: string[] = [];
    for (let i = 0; i < 14; i++) {
      await page.keyboard.press(tab);
      order.push(
        await page.evaluate(() => {
          const el = document.activeElement;
          if (!el || el === document.body) return "";
          if (el.closest("[data-focus-card]")) return "card";
          if (el.closest('nav[aria-label="Sections"]')) return "bar";
          if (el.getAttribute("aria-label") === "Back to the room") return "back";
          return "other";
        }),
      );
    }
    // each region once, in this order
    const regions = order.filter((r, i) => r && r !== order[i - 1]);
    expect(regions.slice(0, 3)).toEqual(["back", "card", "bar"]);
  });

  test("the arrows between projects say which way they go, and to what", async ({ page }) => {
    await page.goto(`projects/${projects[0].slug}/`);
    const n = projects.length;
    await expect(page.getByRole("link", { name: `Previous project: ${projects[n - 1].title}` })).toBeVisible();
    await expect(page.getByRole("link", { name: `Next project: ${projects[1].title}` })).toBeVisible();
  });
});

/** Whether the room's loading screen can be seen: present, and not covered at its message. */
async function loaderShowing(page: Page) {
  return page.evaluate(() => {
    const status = [...document.querySelectorAll("p")].find((p) => p.textContent === "Loading the room…");
    if (!status) return false;
    const box = status.getBoundingClientRect();
    return document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2) === status;
  });
}

test.describe("without JavaScript", () => {
  test.use({ javaScriptEnabled: false });

  // The cards and the post are in the page's HTML; their entrance animations
  // used to leave them at opacity 0 for good, behind an endless loading screen.
  for (const [path, heading] of [
    ["about/", "Hi, I'm Abhinav."],
    [`projects/${projects[0].slug}/`, projects[0].title],
    ["blog/thinking-reed/", "Thinking Reed"],
    ["no-such-page/", "This page isn't here"],
  ]) {
    test(`/${path} can be read`, async ({ page }) => {
      await page.goto(path);
      const h1 = page.getByRole("heading", { level: 1, name: heading });
      await expect(h1).toBeVisible();
      const shown = await h1.evaluate((el) => {
        let opacity = 1;
        for (let e: Element | null = el; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
        return opacity;
      });
      expect(shown).toBe(1);
      // what's on top at the heading is the heading, not a loading screen
      const box = (await h1.boundingBox())!;
      const top = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("h1")?.textContent ?? "", [box.x + 10, box.y + box.height / 2]);
      expect(top).toBe(heading);
      expect(await loaderShowing(page)).toBe(false);
    });
  }

  test("the room's page points to the simple view", async ({ page }) => {
    await page.goto("");
    // (a <noscript> note: Playwright's text and role locators skip those, so it's found by its place)
    const note = await page.evaluate(() => {
      const el = document.elementFromPoint(innerWidth / 2, innerHeight / 2 - 30);
      return el?.closest("div")?.textContent ?? "";
    });
    expect(note).toContain("The 3D room needs JavaScript");
    await expect(page.locator('noscript a[href$="/simple/"]')).toBeVisible();
    expect(await loaderShowing(page)).toBe(false);
  });
});

test.describe("without WebGL", () => {
  // As in a browser with WebGL turned off, or a machine that can't run it.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      const getContext = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, ...rest: unknown[]) {
        if (/webgl/.test(type)) return null;
        return (getContext as (...a: unknown[]) => unknown).call(this, type, ...rest);
      } as typeof getContext;
    });
  });

  test("the first screen lists every section", async ({ page }) => {
    await page.goto("");
    // the room's still stands in, its spots as links
    await expect(page.getByRole("link", { name: "About: my locker" })).toBeVisible();
    for (const name of ["About", "Projects", "Resume", "Blog", "Contact"]) {
      await expect(page.getByRole("link", { name, exact: true }).last()).toBeVisible();
    }
    await page.getByRole("link", { name: "Resume", exact: true }).last().click();
    await expect(page).toHaveURL(/\/resume\/?$/);
    await expect(page.getByRole("heading", { level: 1, name: "Experience" })).toBeVisible();
  });

  for (const [path, heading] of [
    ["about/", "Hi, I'm Abhinav."],
    [`projects/${projects[0].slug}/`, projects[0].title],
    ["no-such-page/", "This page isn't here"],
  ]) {
    test(`/${path} shows its card, says where the simple view is, and covers nothing`, async ({ page }) => {
      await page.goto(path);
      const card = page.locator("[data-focus-card]");
      await expect(card.getByRole("heading", { level: 1, name: heading })).toBeVisible();
      await expect(card).toHaveCSS("opacity", "1");
      const simple = card.getByRole("link", { name: "Everything is in the simple view" });
      await expect(simple).toBeVisible();
      // the simple-view link, and the bottom bar's links, are on top where they're drawn
      const links = [simple, ...(await page.getByRole("navigation", { name: "Sections" }).getByRole("link").all())];
      for (const link of links) {
        const box = (await link.boundingBox())!;
        const onTop = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest("a")?.outerHTML ?? "", [box.x + box.width / 2, box.y + box.height / 2]);
        expect(onTop).toBe(await link.evaluate((a) => a.outerHTML));
      }
    });
  }
});

test.describe("with storage blocked", () => {
  test.skip(({ isMobile }) => isMobile, "the team sheet is desktop only");
  // As in Safari with "Block all cookies", and some in-app browsers.
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      for (const name of ["localStorage", "sessionStorage"]) {
        Object.defineProperty(window, name, {
          get() {
            throw new DOMException("The operation is insecure.", "SecurityError");
          },
        });
      }
    });
  });

  test("the team sheet still tucks away and comes back", async ({ page }) => {
    // the tests' stored choices can't be read here, so ask for them in the address:
    // the live room, and its lighter GPU-less version (this test is about storage,
    // and the full room at twice the resolution timed out on CI's WebKit)
    await page.goto("?room=3d&gl=software");
    await waitForRoom(page);
    await page.getByRole("button", { name: "Hide the team sheet" }).click();
    await expect(page.getByRole("button", { name: "Show the team sheet" })).toBeVisible();
    await page.getByRole("button", { name: "Show the team sheet" }).click();
    await expect(page.getByRole("button", { name: "Hide the team sheet" })).toBeVisible();
  });
});
