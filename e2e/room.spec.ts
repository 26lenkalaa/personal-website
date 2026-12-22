import { expect, test } from "@playwright/test";
import { posts } from "../src/content/posts";
import { projects } from "../src/content/projects";
import { clickObject, trackErrors, waitForRoom } from "./helpers";

test.describe("the 3D room", () => {
  // On phones the room is wider than the screen and pans, so objects are tapped
  // through the link bar instead (tested below); 3D clicks are checked on desktop.
  test("loads without errors", async ({ page }) => {
    const errors = trackErrors(page);
    await page.goto("");
    await expect(page).toHaveTitle("Abhi's Clubhouse");
    await waitForRoom(page);
    await expect(page.locator("canvas")).toBeVisible();
    expect(errors).toEqual([]);
  });

  // Each trophy opens its own project. The label text is the project's title.
  for (const p of projects) {
    test(`clicking the ${p.title} trophy opens its project`, async ({ page, isMobile }) => {
      test.skip(isMobile, "desktop only");
      await page.goto("");
      await waitForRoom(page);
      await clickObject(page, p.title);
      await expect(page).toHaveURL(new RegExp(`/projects/${p.slug}/?$`));
      await expect(page.getByRole("heading", { level: 1, name: p.title })).toBeVisible();
    });
  }

  // Each post is a clipping on the boot-room board; its label is the post's title.
  for (const post of posts) {
    test(`clicking the ${post.title} book opens the post`, async ({ page, isMobile }) => {
      test.skip(isMobile, "desktop only");
      await page.goto("");
      await waitForRoom(page);
      await clickObject(page, post.title);
      await expect(page).toHaveURL(new RegExp(`/blog/${post.slug}/?$`));
      await expect(page.getByRole("heading", { level: 1, name: post.title })).toBeVisible();
    });
  }

  test("the ball can be kicked from the keyboard", async ({ page, isMobile }) => {
    test.skip(isMobile, "phones have no keyboard");
    await page.goto("");
    await waitForRoom(page);
    // The button is last in the room's tab order and hidden until it has
    // focus. (Tabbing all the way to it is slow on GPU-less test machines.)
    const kick = page.getByRole("button", { name: "Kick the ball" });
    const width = async () => (await kick.boundingBox())?.width ?? 0;
    expect(await width()).toBeLessThan(2); // visually hidden
    await kick.focus();
    await expect.poll(width).toBeGreaterThan(60); // a real button now
    await expect(kick).toBeInViewport();
    await page.keyboard.press("Enter");
  });

  const objects = [
    { label: "my locker", path: "about", heading: /about/i },
    { label: "tactics board", path: "resume", heading: /resume/i },
    { label: "the boot room", path: "blog", heading: /blog/i },
    { label: "the tunnel", path: "contact", heading: /contact|talk/i },
    { label: "the trophy cabinet", path: "projects", heading: /projects|trophy/i },
  ];
  for (const o of objects) {
    test(`clicking ${o.label} opens ${o.path}`, async ({ page, isMobile }) => {
      test.skip(isMobile, "desktop only");
      await page.goto("");
      await waitForRoom(page);
      await clickObject(page, o.label);
      await expect(page).toHaveURL(new RegExp(`/${o.path}/?$`));
    });
  }

  test("Escape and the back button return to the room", async ({ page }) => {
    await page.goto("about/");
    await waitForRoom(page);
    await expect(page.getByRole("link", { name: "Back to the room" }).last()).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page).toHaveURL(/\/personal-website\/?$/);

    await page.goto("resume/");
    await waitForRoom(page);
    await page.getByRole("link", { name: "Back to the room" }).first().click();
    await expect(page).toHaveURL(/\/personal-website\/?$/);
  });
});

test.describe("the team sheet", () => {
  test("links to every section, shows only in the room, and tucks away", async ({ page, isMobile }) => {
    test.skip(isMobile, "the team sheet is desktop only; phones get the link bar");
    // A dozen navigations in one test, each waiting on a camera move: on a busy
    // machine it can pass 90s, so give it the long (3x) timeout.
    test.slow();
    await page.goto("");
    await waitForRoom(page);

    // Each row reads as its shirt number or position, then the name: "GK about".
    // "All projects" opens the cabinet's overview.
    const rows = [["GK about", "about"], ["DEF resume", "resume"], ["MID blog", "blog"], ["FWD contact", "contact"], ["all projects", "projects"]];
    for (const [name, path] of rows) {
      await page.getByRole("link", { name, exact: true }).click();
      await expect(page).toHaveURL(new RegExp(`/${path}/?$`));
      // Wait for the page's card before pressing Escape: in WebKit a key pressed
      // mid-navigation could land before the page was listening (a flaky failure).
      await expect(page.getByRole("link", { name: "Back to the room" }).last()).toBeVisible();
      // the sheet only shows in the main room
      await page.keyboard.press("Escape");
      await expect(page).toHaveURL(/\/personal-website\/?$/);
    }

    await page.getByRole("button", { name: "Hide the team sheet" }).click();
    await expect(page.getByRole("button", { name: "Show the team sheet" })).toBeVisible();
    await page.getByRole("button", { name: "Show the team sheet" }).click();
    await expect(page.getByRole("button", { name: "Hide the team sheet" })).toBeVisible();

    await page.getByRole("link", { name: `9 ${projects[0].short ?? projects[0].title}`, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`/projects/${projects[0].slug}/?$`));
    await expect(page.getByRole("button", { name: /team sheet/ })).toHaveCount(0);
  });

  test("remembers whether it was tucked away, across reloads", async ({ page, isMobile }) => {
    test.skip(isMobile, "the team sheet is desktop only");
    // Loads the room three times; give it the long timeout.
    test.slow();
    await page.goto("");
    await waitForRoom(page);
    // a first visit starts with it out
    await page.getByRole("button", { name: "Hide the team sheet" }).click();
    await page.reload();
    await waitForRoom(page);
    await expect(page.getByRole("button", { name: "Show the team sheet" })).toBeVisible();
    await page.getByRole("button", { name: "Show the team sheet" }).click();
    await page.reload();
    await waitForRoom(page);
    await expect(page.getByRole("button", { name: "Hide the team sheet" })).toBeVisible();
  });
});

test("the bottom bar steps About, Projects, Resume, Blog, Contact and wraps", async ({ page }) => {
  // Five camera moves; give it the long timeout.
  test.slow();
  const sections = ["About", "Projects", "Resume", "Blog", "Contact"];
  await page.goto("about/");
  await waitForRoom(page);
  const bar = page.locator("nav", { has: page.locator('[aria-current="page"]') });
  for (let i = 0; i <= sections.length; i++) {
    const here = sections[i % 5];
    const before = sections[(i + 4) % 5];
    const after = sections[(i + 1) % 5];
    await expect(bar.locator('[aria-current="page"]')).toHaveText(here);
    await expect(bar.getByRole("link").first()).toHaveText(before);
    await expect(bar.getByRole("link").last()).toHaveText(after);
    if (i === sections.length) break;
    await bar.getByRole("link").last().click();
    await expect(page).toHaveURL(new RegExp(`/${after.toLowerCase()}/?$`));
  }
});

test.describe("first screen", () => {
  test("shows contact links, my standing and the quick portfolio view", async ({ page, isMobile }) => {
    await page.goto("");
    await expect(page.getByText("Northeastern Honors · Class of 2030")).toBeVisible();
    // phones keep the first screen to one compact strip; their contact links are in the Contact station
    if (isMobile) return;
    const contact = page.getByRole("list", { name: "Contact" });
    await expect(contact.getByRole("link", { name: "abhi.lenkala@gmail.com" })).toHaveAttribute("href", "mailto:abhi.lenkala@gmail.com");
    await expect(contact.getByRole("link", { name: "GitHub" })).toHaveAttribute("href", "https://github.com/26lenkalaa");
    await expect(contact.getByRole("link", { name: "LinkedIn" })).toHaveAttribute("href", "https://www.linkedin.com/in/abhinav-lenkala");
    await expect(page.getByRole("link", { name: "Quick portfolio view" })).toBeVisible();
  });

  test("keyboard focus reaches the quick portfolio view and shows a ring", async ({ page, isMobile, browserName }) => {
    test.skip(isMobile, "phones have no keyboard");
    await page.goto("");
    const quick = page.getByRole("link", { name: "Quick portfolio view" });
    // Safari's Tab skips links unless that's turned on in its settings; Option-Tab always reaches them.
    const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
    for (let i = 0; i < 12 && !(await quick.evaluate((el) => el === document.activeElement)); i++) await page.keyboard.press(tab);
    await expect(quick).toBeFocused();
    const outline = await quick.evaluate((el) => getComputedStyle(el).outlineStyle + " " + getComputedStyle(el).outlineWidth);
    expect(outline).toBe("solid 2px");
  });
});

test("phones get a link bar to the main sections", async ({ page, isMobile }) => {
  test.skip(!isMobile, "phone only");
  // Load the room once and come back with the back button: reloading it for
  // every link took this test past its time limit on CI's GPU-less machines.
  // The simple view goes last, as it's the one link that leaves the room.
  await page.goto("");
  await waitForRoom(page);
  for (const [name, path] of [["Projects", "projects"], ["Resume", "resume"], ["Simple view", "simple"]]) {
    await page.getByRole("link", { name, exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`/${path}/?$`));
    if (path === "simple") break;
    await page.goBack();
    await expect(page).toHaveURL(/\/personal-website\/?$/);
  }
});
