import { expect } from "@playwright/test";
import { seededTest as test } from "./seeds.mjs";
import { cli, rpc, shelf, link, menu, reset, open, expand } from "./helpers.mjs";

// As T3 Code does with subagents: a child gets no row and no badge. The
// parent's row stands for it, its hover card lists it, and the row is the
// active one while the child is open.
test("a parent row stands for its children and lights up while one is open", async ({ page, request, family }) => {
  await reset(request);
  await open(page);
  const { parent, children } = family;
  expect((await cli(["thread", "get", parent.id])).thread.status).toBe("idle");
  for (const child of children) {
    // Ownership notifications can start a parent turn asynchronously. This
    // family's parent is disposable so those turns cannot affect later tests.
    await (await menu(page, child.title)).getByRole("menuitem", { name: "Parent", exact: true }).hover();
    await page.getByRole("menuitemradio", { name: parent.title, exact: true }).click();
    await expect.poll(async () => (await cli(["thread", "get", child.id])).thread.parentThreadId).toBe(parent.id);
    await expect(link(page, child.title)).toHaveCount(0);
  }
  const sidebar = page.locator("[data-shelves-root]");
  const parentLink = shelf(page, "Active").getByRole("link", { name: parent.title, exact: true });
  const row = shelf(page, "Active")
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: parent.title, exact: true }) });
  await expect(parentLink).toBeVisible();
  await expect(row.getByRole("button", { name: /child thread/ })).toHaveCount(0);
  await expect(sidebar.getByRole("list", { name: "Child threads", exact: true })).toHaveCount(0);
  await page.mouse.move(0, 0);
  await row.screenshot({ path: "e2e-artifacts/screenshots/parent-row-after.png", animations: "disabled" });

  // The hover card is the way into a child from the sidebar.
  await parentLink.focus();
  const card = page.getByRole("dialog", { name: "Thread details" });
  await card.getByRole("button", { name: "Subthreads (2)" }).click();
  const subthreads = card.getByRole("list", { name: "Subthreads" });
  for (const { title } of children)
    await expect(subthreads.getByRole("link", { name: new RegExp(title) })).toBeVisible();
  const [first] = children;
  await subthreads.getByRole("link", { name: new RegExp(first.title) }).click();
  await expect(page).toHaveURL(new RegExp(first.id));
  await expect(parentLink).toHaveAttribute("aria-current", "page");
  await page.mouse.move(0, 0);
  await row.screenshot({ path: "e2e-artifacts/screenshots/parent-row-child-open.png", animations: "disabled" });

  // A settled parent still stands for its open child, as a one-line row.
  await rpc(request, "settle", { threadId: parent.id });
  await expand(page, "Settled");
  const settledLink = shelf(page, "Settled").getByRole("link", { name: new RegExp(parent.title) });
  await expect(settledLink).toHaveAttribute("aria-current", "page");
  const settledRow = shelf(page, "Settled")
    .getByRole("listitem")
    .filter({ has: page.getByRole("link", { name: new RegExp(parent.title) }) });
  await expect(settledRow.getByRole("button", { name: /child thread/ })).toHaveCount(0);
  for (const { title } of children) {
    await expect(sidebar.getByRole("link", { name: new RegExp(title) })).toHaveCount(0);
  }
});
