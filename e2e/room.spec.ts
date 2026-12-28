import { expect, test } from "@playwright/test";
import { posts } from "../src/content/posts";
import { projects } from "../src/content/projects";
import { afterFrames, clickObject, objectPoint, trackErrors, waitForRoom } from "./helpers";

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

  // On a short laptop screen (where the room's view of the floor ends
  // soonest), the ball sits inside the woven crest's circle, in view and clear
  // of the team sheet, and a click kicks it.
  test("the ball rests in view on the carpet, clear of the team sheet, and a click kicks it", async ({ page, isMobile }) => {
    test.skip(isMobile, "desktop only");
    test.slow(); // the room's load, then the camera settling after each move of the mouse
    await page.setViewportSize({ width: 1280, height: 720 });
    await page.goto("");
    await waitForRoom(page);
    // its "Kick me" label floats over it (shown on hover)
    const label = page.getByText("Kick me", { exact: true });
    const centre = async () => {
      let last: { x: number; y: number } | null = null;
      for (let i = 0; i < 40; i++) {
        const box = await label.boundingBox();
        const now = box ? { x: box.x + box.width / 2, y: box.y + box.height / 2 } : null;
        if (now && last && Math.abs(now.x - last.x) < 2 && Math.abs(now.y - last.y) < 2) return now;
        last = now;
        await afterFrames(page);
      }
      throw new Error("the ball's label never settled");
    };
    // (shown on hover, as React has it: not the opacity, which eases in)
    const shown = () => label.evaluate((el) => el.classList.contains("opacity-100"));
    // the mouse near it first, so the camera's sway towards the pointer has settled
    let over = await centre();
    await page.mouse.move(over.x, over.y + 50);
    over = await centre();
    // the label floats 0.36 m over the ball's middle, about 57px over it here
    // (the ball is some 34px across); it shows while the pointer is on the ball
    const ball = { x: over.x, y: over.y + 57 };
    await page.mouse.move(ball.x, ball.y);
    await expect.poll(shown, { message: "the ball is under the pointer", timeout: 20_000 }).toBe(true);
    expect(ball.y, "well above the bottom edge").toBeLessThan(720 - 60);
    const sheet = (await page.getByText("TEAM SHEET", { exact: true }).locator("xpath=ancestor::div[contains(@class,'fixed')][1]").boundingBox())!;
    expect(ball.x > sheet.x + sheet.width || ball.y < sheet.y, "clear of the team sheet").toBe(true);

    await page.mouse.click(ball.x, ball.y);
    // kicked: the label goes, and the ball rolls away
    await expect.poll(shown).toBe(false);
    await expect
      .poll(async () => {
        const box = (await label.boundingBox())!;
        return Math.hypot(box.x + box.width / 2 - over.x, box.y + box.height / 2 - over.y);
      })
      .toBeGreaterThan(20);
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

  // About doesn't lift my shirt out (turned round and enlarged, it looked
  // oversized and stiff, over the dividers): it stays on its hanger in the
  // locker, back out, like the others. It may swing on its hook as the camera
  // arrives, but never with reduced motion, and it never bobs.
  test.describe("with reduced motion", () => {
    test.use({ reducedMotion: "reduce" });
    test("my shirt hangs still in its locker on About", async ({ page }) => {
      await page.goto("about/");
      await waitForRoom(page);
      // my locker's label floats over its sign; the sign, nameplate and shirt are below it
      const { x, y } = await objectPoint(page, "my locker");
      const size = page.viewportSize()!;
      const clip = { x: Math.max(0, x - 80), y, width: 160, height: Math.min(size.height * 0.45, size.height - y) };
      const shot = () => page.screenshot({ clip });
      // once the room has settled (the lens has pulled focus, a software
      // room's last textures are in): two looks 1.2 s apart agree. (Half a
      // second was too short on a slow software phone, where a frame can take
      // that long.) A swing would still show: its period is 1.55 s.
      await expect
        .poll(async () => {
          const before = await shot();
          await afterFrames(page, 3, 1200);
          return (await shot()).equals(before);
        })
        .toBe(true);
      // ...nothing there moves for the next two seconds (a bob of a few pixels would show)
      const still = await shot();
      for (let i = 0; i < 3; i++) {
        await afterFrames(page, 3, 700);
        expect((await shot()).equals(still), "the shirt hasn't moved").toBe(true);
      }
    });
  });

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
    await expect(contact.getByRole("link", { name: "lenkala.a@northeastern.edu" })).toHaveAttribute("href", "mailto:lenkala.a@northeastern.edu");
    await expect(contact.getByRole("link", { name: "abhi.lenkala@gmail.com" })).toHaveAttribute("href", "mailto:abhi.lenkala@gmail.com");
    await expect(contact.getByRole("link", { name: "GitHub" })).toHaveAttribute("href", "https://github.com/26lenkalaa");
    await expect(contact.getByRole("link", { name: "LinkedIn" })).toHaveAttribute("href", "https://www.linkedin.com/in/abhinav-lenkala");
    // (the header's: the loader lists it too while the room loads)
    await expect(page.locator("[data-intro]").getByRole("link", { name: "Quick portfolio view" })).toBeVisible();
  });

  test("keyboard focus reaches the quick portfolio view and shows a ring", async ({ page, isMobile, browserName }) => {
    test.skip(isMobile, "phones have no keyboard");
    await page.goto("");
    const quick = page.locator("[data-intro]").getByRole("link", { name: "Quick portfolio view" });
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
  for (const [name, path] of [["Projects", "projects"], ["Resume", "resume"], ["Quick view", "simple"]]) {
    await page.getByRole("link", { name, exact: true }).first().click();
    await expect(page).toHaveURL(new RegExp(`/${path}/?$`));
    if (path === "simple") break;
    await page.goBack();
    await expect(page).toHaveURL(/\/personal-website\/?$/);
  }
});
