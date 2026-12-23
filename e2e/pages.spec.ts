import { expect, test } from "@playwright/test";
import { posts } from "../src/content/posts";
import { projects } from "../src/content/projects";
import { setPost } from "../src/app/blog/smartQuotes";
import { trackErrors, waitForRoom } from "./helpers";

test.describe("project pages", () => {
  for (const project of projects.filter((p) => p.images?.length)) {
    test(`Read more on ${project.title} shows the diagram and screenshots`, async ({
      page,
    }) => {
      await page.goto(`projects/${project.slug}/`);
      await waitForRoom(page);
      await expect(
        page.getByRole("heading", { level: 1, name: project.title }),
      ).toBeVisible();

      await page.getByRole("button", { name: /read more/i }).click();
      await expect(
        page.locator("svg[role=img], figure svg").first(),
      ).toBeVisible();
      for (const img of project.images ?? []) {
        const el = page.getByAltText(img.alt).filter({ visible: true }).first();
        await expect(el).toBeVisible();
        // images load lazily, when scrolled to; scrolled directly, without waiting for
        // the card to be "stable" (on CI's slow WebKit that wait ran past the time limit)
        await el.evaluate((i) => i.scrollIntoView({ block: "center" }));
        // loaded, not a broken link
        await expect
          .poll(() =>
            el.evaluate(
              (i: HTMLImageElement) => i.complete && i.naturalWidth > 0,
            ),
          )
          .toBe(true);
      }
    });
  }

  test("clicking a diagram enlarges it, and Escape closes it", async ({ page }) => {
    await page.goto("projects/cvc-spectrum-analysis/");
    await waitForRoom(page);
    await page.getByRole("button", { name: /read more/i }).click();
    await page.getByRole("button", { name: /^Enlarge:/ }).first().click();
    await expect(page.locator("dialog[open]")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("dialog[open]")).toHaveCount(0);
    await expect(page).toHaveURL(/\/projects\/cvc-spectrum-analysis\/?$/);
  });

  test("Escape steps back from a project to the cabinet, then to the room", async ({ page }) => {
    await page.goto(`projects/${projects[0].slug}/`);
    await waitForRoom(page);
    await expect(page.getByRole("heading", { level: 1, name: projects[0].title })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/projects\/?$/);
    await expect(page.getByRole("heading", { level: 1, name: "Things I've built" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/personal-website\/?$/);
  });

  test("arrow keys step between projects", async ({ page }) => {
    await page.goto(`projects/${projects[0].slug}/`);
    await waitForRoom(page);
    await page.keyboard.press("ArrowRight");
    await expect(page).toHaveURL(
      new RegExp(`/projects/${projects[1].slug}/?$`),
    );
    await page.keyboard.press("ArrowLeft");
    await expect(page).toHaveURL(
      new RegExp(`/projects/${projects[0].slug}/?$`),
    );
  });

  // The hint says what Read more opens; once it's open, the hint is stale.
  test("the Read more hint goes once Read more is open", async ({ page }) => {
    await page.goto(`projects/${projects[0].slug}/`);
    const hint = page.getByText(/under Read more\.$/);
    await expect(hint).toBeVisible();
    await page.getByRole("button", { name: /read more/i }).click();
    await expect(page.getByRole("button", { name: "Show less" })).toBeVisible();
    await expect(hint).toBeHidden();
  });

  test("the site's own project page has a single brand in its title", async ({
    page,
  }) => {
    await page.goto("projects/abhis-clubhouse/");
    await expect(page).toHaveTitle(
      "How this site was built · Abhi's Clubhouse",
    );
  });

  test("the Read more hint reads as one sentence in the page's text", async ({ page }) => {
    await page.goto("projects/watertracker/");
    // one text node, so every way of reading the DOM keeps the space
    const hint = page.getByText("full write-up under Read more.");
    await expect(hint).toBeVisible();
    expect(await hint.evaluate((el) => el.childNodes.length)).toBe(1);
  });
});

test.describe("simple view", () => {
  test("lists every project in a box that opens to its details, and jumps to sections", async ({ page }) => {
    await page.goto("simple/");
    for (const p of projects) {
      await expect(
        page.getByRole("heading", { name: p.title }).first(),
      ).toBeVisible();
    }
    const first = page.locator("#projects details").first();
    await expect(first.getByText(projects[0].body[0], { exact: true })).toBeHidden();
    await first.locator("summary").click();
    await expect(first.getByText(projects[0].body[0], { exact: true })).toBeVisible();
    const nav = page.getByRole("navigation", { name: "Sections" });
    await nav.getByRole("link", { name: "Skills" }).click();
    await expect(page).toHaveURL(/#skills$/);
    await expect(page.locator("#skills")).toBeInViewport();
    await expect(nav).toBeInViewport();
    // Opaque at every width while text scrolls under it: a mask on the bar
    // itself (for the narrow-screen fade) would make its background see-through.
    const look = await nav.evaluate((el) => {
      const s = getComputedStyle(el);
      return { mask: s.maskImage || s.webkitMaskImage || "none", bg: s.backgroundColor };
    });
    expect(look).toEqual({ mask: "none", bg: "rgb(243, 240, 232)" });
  });

  test("the resume PDF downloads", async ({ page, request }) => {
    await page.goto("simple/");
    const href = await page
      .getByRole("link", { name: /resume pdf/i })
      .getAttribute("href");
    expect(href).toBeTruthy();
    const res = await request.get(href!);
    expect(res.status()).toBe(200);
    expect(res.headers()["content-type"]).toContain("application/pdf");
  });
});

// GitHub Pages answers every unknown address with the same 404.html, built
// for a made-up path. Under a section (an old project link, say) the page used
// to throw React's hydration error #418, and under /blog/ the HUD took the
// address for a post and hid its Back button and bottom bar.
test.describe("an unknown address under a section", () => {
  for (const path of ["projects/no-such-project/", "about/nope/", "blog/no-such-post/", "about/index.html"]) {
    test(`${path} loads without errors`, async ({ page }) => {
      const errors = trackErrors(page);
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
      await page.waitForTimeout(1500); // hydration, and React's recovery if it had failed
      expect(errors.filter((e) => /#418|#423|#425|hydrat/i.test(e))).toEqual([]);
    });
  }

  test("under the blog it's a 404, with the way back and the bottom bar", async ({ page }) => {
    await page.goto("blog/no-such-post/");
    await expect(page.getByRole("heading", { level: 1, name: "This page isn't here" })).toBeVisible();
    // the corner's way back, and the bar's link to the section's main view
    await expect(page.locator('a[aria-label="Back to the room"]').first()).toBeVisible();
    await expect(page.getByRole("link", { name: "All blog" })).toBeVisible();
  });
});

// GitHub Pages serves every page at its index.html too. It's the same page:
// read as another address, the room under it differed from the page's HTML
// (React error #418, on the overview, the simple view and a post), and the
// simple view and a shared post started the room they leave waiting.
test.describe("a page's index.html address", () => {
  for (const path of ["index.html", "simple/index.html", "blog/thinking-reed/index.html"]) {
    test(`${path} is the same page, without errors`, async ({ page }) => {
      const errors = trackErrors(page);
      const roomFiles: string[] = [];
      page.on("request", (r) => {
        if (/\/(models|lightmaps|textures)\//.test(r.url())) roomFiles.push(r.url());
      });
      await page.goto(path);
      await expect(page.getByRole("heading", { level: 1 }).first()).toBeVisible();
      await page.waitForTimeout(3000); // hydration, and past the 2.5 s the room waits at most
      expect(errors.filter((e) => /#418|#423|#425|hydrat/i.test(e))).toEqual([]);
      // the overview starts its room; the simple view and a post leave it waiting
      if (path !== "index.html") expect(roomFiles).toEqual([]);
    });
  }
});

test("an unknown address says so, with ways back", async ({ page }) => {
  const res = await page.goto("no-such-page/");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { level: 1, name: "This page isn't here" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Quick portfolio view" }).last()).toBeVisible();
  await page.getByRole("link", { name: "Back to the room" }).last().click();
  await expect(page).toHaveURL(/\/personal-website\/?$/);
});

test.describe("the blog", () => {
  for (const post of posts) {
    test(`${post.title} is listed, reads in full, and Escape goes back to the board`, async ({ page }) => {
      await page.goto("blog/");
      await page.getByRole("link", { name: new RegExp(post.title) }).first().click();
      await expect(page).toHaveURL(new RegExp(`/blog/${post.slug}/?$`));
      await expect(page.getByRole("heading", { level: 1, name: post.title })).toBeVisible();
      // every paragraph, word for word (with typographic apostrophes), and the sign-off
      const set = setPost(post);
      for (const paragraph of set.body) await expect(page.getByText(paragraph, { exact: true })).toBeVisible();
      for (const line of set.signoff ?? []) await expect(page.getByText(line, { exact: true }).last()).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page).toHaveURL(/\/blog\/?$/);
    });
  }

  // The post's page covers the sound button's corner: it sat there dimmed, Tab
  // still reached it out of sight, and a click on it closed the post.
  test("an open post has no sound button under it, and the board has it back", async ({ page }) => {
    const sound = page.getByRole("button", { name: /^Sound (on|off)$/ });
    await page.goto(`blog/${posts[0].slug}/`);
    await expect(page.getByRole("heading", { level: 1, name: posts[0].title })).toBeVisible();
    await expect(sound).toHaveCount(0);
    // the post's HTML shows before its code runs: wait until it has taken the
    // keyboard (it moves focus into itself), or an early Escape goes nowhere
    await expect.poll(() => page.evaluate(() => document.activeElement !== document.body)).toBe(true);
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/blog\/?$/);
    await expect(sound).toBeVisible();
  });

  // The post mixed curly apostrophes with the odd straight one in one paragraph.
  test("the post's apostrophes all match", async ({ page }) => {
    await page.goto(`blog/${posts[0].slug}/`);
    const text = (await page.locator("article").innerText()).replace(/“[^”]*”/g, "");
    expect(text).not.toMatch(/\w'\w/);
  });

  // A click on the dimmed room around the page closes it, like Escape (and like
  // the enlarged pictures, which close on a click beside them).
  test("a click beside the post goes back to the board", async ({ page, isMobile }) => {
    test.skip(isMobile, "on a phone the page fills the screen");
    await page.goto(`blog/${posts[0].slug}/`);
    await expect(page.getByRole("heading", { level: 1, name: posts[0].title })).toBeVisible();
    await page.mouse.click(40, 400);
    await expect(page).toHaveURL(/\/blog\/?$/);
  });

  // The simple view is the quick way through (and the only practical one
  // without a GPU): a post opened from it leads back to it, not into the room.
  test("a post opened from the simple view leads back to it", async ({ page }) => {
    const post = posts[0];
    await page.goto("simple/");
    const box = page.locator("#writing details").first();
    await box.locator("summary").click();
    await box.getByRole("link", { name: /Read it on its own page/ }).click();
    await expect(page.getByRole("heading", { level: 1, name: post.title })).toBeVisible();
    await expect(page.getByRole("link", { name: "Back to the simple view" }).first()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/simple\/(#writing)?$/);
    await expect(page.getByRole("heading", { level: 1, name: "Abhinav Lenkala" })).toBeVisible();
  });

  test("the simple view has each post in a box under Writing that opens to the full text", async ({ page }) => {
    await page.goto("simple/");
    await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Writing" }).click();
    await expect(page).toHaveURL(/#writing$/);
    for (const post of posts) {
      const box = page.locator("#writing details").filter({ has: page.getByRole("heading", { name: post.title }) });
      await expect(box.getByRole("heading", { name: post.title })).toBeVisible();
      // closed: the opening line shows as a preview, and the full text is folded away
      const opening = setPost(post).body[0];
      await expect(box.locator("summary").getByText(opening, { exact: true })).toBeVisible();
      const own = box.getByRole("link", { name: /Read it on its own page/ });
      await expect(own).toBeHidden();
      // open: the full text, and a link to the post's own page
      await box.locator("summary").click();
      await expect(box.locator("summary").getByText(opening, { exact: true })).toBeHidden();
      await expect(box.locator("summary ~ div").getByText(opening, { exact: true })).toBeVisible();
      await expect(own).toHaveAttribute("href", new RegExp(`/blog/${post.slug}/?(\\?from=simple)?$`));
    }
    // and the section links to the blog
    await page.locator("#writing").getByRole("link", { name: /All posts on the blog/ }).click();
    await expect(page).toHaveURL(/\/blog\/?$/);
  });
});

// Search engines: a sitemap with every page at its full address, a pointer to
// it, and one canonical address per page (the same page answers at /about/,
// /about/index.html, /about/?utm_source=…). Phones paint their toolbar navy.
test.describe("site plumbing", () => {
  test("robots.txt points at a sitemap listing every page", async ({ request }) => {
    const robots = await request.get("robots.txt");
    expect(robots.status()).toBe(200);
    expect(await robots.text()).toMatch(/Sitemap: https:\/\/\S+\/personal-website\/sitemap\.xml/);
    const sitemap = await request.get("sitemap.xml");
    expect(sitemap.status()).toBe(200);
    const xml = await sitemap.text();
    const paths = ["", "about/", "projects/", "resume/", "blog/", "contact/", "simple/", ...projects.map((p) => `projects/${p.slug}/`), ...posts.map((p) => `blog/${p.slug}/`)];
    for (const path of paths) expect(xml).toContain(`/personal-website/${path}</loc>`);
    expect(xml.match(/<loc>/g)?.length).toBe(paths.length);
  });

  for (const path of ["", "about/", `projects/${projects[0].slug}/`, `blog/${posts[0].slug}/`, "simple/"]) {
    test(`/${path} names its canonical address and a navy theme colour`, async ({ page }) => {
      await page.goto(`${path}?utm_source=test`);
      await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", new RegExp(`/personal-website/${path}$`));
      await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#0c1636");
    });
  }
});
