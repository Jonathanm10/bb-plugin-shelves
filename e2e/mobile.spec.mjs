import { expect } from "@playwright/test";
import { test, fixture, reset, link } from "./helpers.mjs";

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
    // The long label wraps inside the menu instead of spilling past it.
    expect(await menu.evaluate((node) => node.scrollWidth - node.clientWidth)).toBe(0);
    await page.keyboard.press("Escape");
    await expect(menu).toBeHidden();
  }
});
