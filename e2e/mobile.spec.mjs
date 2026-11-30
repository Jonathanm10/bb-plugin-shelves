import { expect } from "@playwright/test";
import { test, fixture, reset, link, shelf } from "./helpers.mjs";

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "no-preference" });

test("mobile sidebar opens a thread", async ({ page, request }) => {
  await reset(request);
  await page.goto(fixture.url);
  const toggle = page.getByRole("button", { name: /Toggle sidebar/i });
  await toggle.tap();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(link(page, fixture.threads[0].title)).toBeVisible();
  expect(
    await page
      .locator("[data-shelves-root] *")
      .evaluateAll((nodes) => nodes.filter((node) => "__aa_tgt" in node).length),
  ).toBe(0);
  await link(page, fixture.threads[0].title).tap();
  await expect(page).toHaveURL(new RegExp(fixture.threads[0].id));
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.tap();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  await expect(link(page, fixture.threads[1].title)).toBeVisible();
  await link(page, fixture.threads[1].title).tap();
  await expect(page).toHaveURL(new RegExp(fixture.threads[1].id));
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
});

test("a wide row menu stays on a phone screen wherever it opens", async ({ page, request }) => {
  await reset(request);
  await page.goto(fixture.url);
  await page.getByRole("button", { name: /Toggle sidebar/i }).tap();
  const row = link(page, fixture.threads[0].title);
  await expect(row).toBeVisible();
  const menu = page.getByRole("menu", { name: "Thread actions", exact: true });
  // Left of center, center, and right of center: at center neither side has room.
  // On a 320px screen neither side has even the menu's usual 176px minimum.
  for (const [width, x] of [
    [390, 120],
    [390, 200],
    [390, 280],
    [320, 160],
  ]) {
    await page.setViewportSize({ width, height: 844 });
    const box = await row.boundingBox();
    await row.click({ button: "right", position: { x: x - box.x, y: box.height / 2 } });
    await expect(menu).toBeVisible();
    // Another plugin's action can carry a long label, such as bb's "New thread on <branch>".
    await menu
      .getByRole("menuitem")
      .first()
      .evaluate((item) => item.append(" on feature/bb-env-setup"));
    await expect(async () => {
      const rect = await menu.boundingBox();
      expect(rect.x, `menu left edge after a press at x=${x} on a ${width}px screen`).toBeGreaterThanOrEqual(0);
      expect(rect.x + rect.width, `menu right edge after a press at x=${x} on a ${width}px screen`).toBeLessThanOrEqual(
        width,
      );
    }).toPass({ timeout: 2_000 });
    // The menu slides into view at its full width, so the long label stays on one line.
    const [first, second] = await menu
      .getByRole("menuitem")
      .evaluateAll((items) => items.slice(0, 2).map((item) => item.getBoundingClientRect().height));
    expect(first, `long item height after a press at x=${x} on a ${width}px screen`).toBe(second);
    expect(await menu.evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
  }
});

test("row submenus stay on a phone screen wherever the menu opens", async ({ page, request }) => {
  await reset(request);
  await page.goto(fixture.url);
  await page.getByRole("button", { name: /Toggle sidebar/i }).tap();
  const row = link(page, fixture.threads[0].title);
  await expect(row).toBeVisible();
  const menu = page.getByRole("menu", { name: "Thread actions", exact: true });
  for (const [width, x] of [
    [390, 120],
    [390, 200],
    [390, 280],
    [320, 160],
  ]) {
    await page.setViewportSize({ width, height: 844 });
    for (const name of ["Parent", "Project", "Snooze", "Notifications", "Copy"]) {
      const box = await row.boundingBox();
      await row.click({ button: "right", position: { x: x - box.x, y: box.height / 2 } });
      await expect(menu).toBeVisible();
      await menu.getByRole("menuitem", { name, exact: true }).tap();
      const submenu = page.getByRole("menu", { name, exact: true });
      await expect(submenu).toBeVisible();
      await expect(async () => {
        const rect = await submenu.boundingBox();
        const where = `${name} submenu after a press at x=${x} on a ${width}px screen`;
        expect(rect.x, `${where}: left edge`).toBeGreaterThanOrEqual(0);
        expect(rect.x + rect.width, `${where}: right edge`).toBeLessThanOrEqual(width);
      }).toPass({ timeout: 2_000 });
      await page.keyboard.press("Escape");
      await page.keyboard.press("Escape");
      await expect(menu).toBeHidden();
    }
  }
});

test("settling the top open thread opens the row below and keeps the phone sidebar open", async ({ page, request }) => {
  await reset(request);
  await page.goto(fixture.url);
  const toggle = page.getByRole("button", { name: /Toggle sidebar/i });
  await toggle.tap();
  await expect(shelf(page, "Active").getByRole("link")).toHaveCount(fixture.threads.length);
  const [open, next] = (
    await shelf(page, "Active")
      .getByRole("link")
      .evaluateAll((links) => links.map((node) => node.getAttribute("aria-label")))
  ).map((title) => fixture.threads.find((thread) => thread.title === title));
  await link(page, open.title).tap();
  await expect(page).toHaveURL(new RegExp(open.id));
  await expect(toggle).toHaveAttribute("aria-expanded", "false");
  await toggle.tap();
  await expect(toggle).toHaveAttribute("aria-expanded", "true");
  const row = link(page, open.title).locator("xpath=..");
  await expect(row.getByRole("button", { name: "Settle thread" })).toBeVisible();
  await page.screenshot({ path: "e2e-artifacts/screenshots/settle-open-1-before.png" });
  await row.getByRole("button", { name: "Settle thread" }).tap();
  // The thread behind the drawer moves to the row below; the drawer stays.
  await expect(page).toHaveURL(new RegExp(next.id));
  await expect(link(page, open.title)).toHaveCount(0);
  await expect(link(page, next.title)).toHaveAttribute("aria-current", "page");
  // A closed drawer still counts as visible and in the viewport to Playwright,
  // so ask whether a remaining row is what a tap at its center would hit.
  await page.waitForTimeout(500);
  await page.screenshot({ path: "e2e-artifacts/screenshots/settle-open-2-after.png" });
  const underTap = (node) => {
    const rect = node.getBoundingClientRect();
    return node.contains(document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2));
  };
  expect(await link(page, next.title).evaluate(underTap)).toBe(true);
});
