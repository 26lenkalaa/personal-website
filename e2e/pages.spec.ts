import { expect, test } from "@playwright/test";
import { posts } from "../src/content/posts";
import { projects } from "../src/content/projects";
import { waitForRoom } from "./helpers";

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

  test("the site's own project page has a single brand in its title", async ({
    page,
  }) => {
    await page.goto("projects/abhis-clubhouse/");
    await expect(page).toHaveTitle(
      "How this site was built · Abhi's Clubhouse",
    );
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
      // every paragraph, word for word, and the sign-off
      for (const paragraph of post.body) await expect(page.getByText(paragraph, { exact: true })).toBeVisible();
      for (const line of post.signoff ?? []) await expect(page.getByText(line, { exact: true }).last()).toBeVisible();
      await page.keyboard.press("Escape");
      await expect(page).toHaveURL(/\/blog\/?$/);
    });
  }

  test("the simple view has each post in a box under Writing that opens to the full text", async ({ page }) => {
    await page.goto("simple/");
    await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Writing" }).click();
    await expect(page).toHaveURL(/#writing$/);
    for (const post of posts) {
      const box = page.locator("#writing details").filter({ has: page.getByRole("heading", { name: post.title }) });
      await expect(box.getByRole("heading", { name: post.title })).toBeVisible();
      // closed: the opening line shows as a preview, and the full text is folded away
      await expect(box.locator("summary").getByText(post.body[0], { exact: true })).toBeVisible();
      const own = box.getByRole("link", { name: /Read it on its own page/ });
      await expect(own).toBeHidden();
      // open: the full text, and a link to the post's own page
      await box.locator("summary").click();
      await expect(box.locator("summary").getByText(post.body[0], { exact: true })).toBeHidden();
      await expect(box.locator("summary ~ div").getByText(post.body[0], { exact: true })).toBeVisible();
      await expect(own).toHaveAttribute("href", new RegExp(`/blog/${post.slug}/?$`));
    }
    // and the section links to the blog
    await page.locator("#writing").getByRole("link", { name: /All posts on the blog/ }).click();
    await expect(page).toHaveURL(/\/blog\/?$/);
  });
});

