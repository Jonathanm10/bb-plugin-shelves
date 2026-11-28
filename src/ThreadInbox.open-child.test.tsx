// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { screen, within } from "@testing-library/react";
import { renderSlot } from "./test-slot";
import { defaultSidebarSettings, inbox, listProps, loadInboxApp, thread } from "./test-inbox";

vi.mock("sonner", async () => (await import("./test-inbox")).sonnerMock());

await loadInboxApp();

// T3 Code gives a subagent no sidebar row: its nearest listed ancestor stands
// for it, and that row is the active one while the subagent is open.
describe("an open child thread", () => {
  it.each([
    ["Active", "full", false],
    ["Active", "compact-all", false],
    ["Settled", "full", true],
  ] as const)("marks its parent's row active in %s (%s)", async (shelfName, threadDisplay, settled) => {
    // Settled starts folded: the open child keeps its parent's row in view.
    renderSlot(
      inbox,
      { ...listProps, activeThreadId: "child" },
      {
        sidebarThreads: {
          status: "ready",
          threads: [
            thread({ id: "parent", title: "Parent" }),
            thread({ id: "child", title: "Child", parentThreadId: "parent" }),
          ],
          projects: [{ id: "proj_1", name: "bb", isPersonal: false, href: "", settingsHref: "" }],
        },
        rpc: {
          getSidebarSettings: () => ({ ...defaultSidebarSettings, threadDisplay }),
          listLifecycle: () => ({
            rows: settled
              ? ["parent", "child"].map((threadId) => ({
                  threadId,
                  settledAt: 200,
                  snoozedUntil: null,
                  snoozedAt: null,
                }))
              : [],
          }),
        },
      },
    );
    const shelf = await screen.findByRole("region", { name: shelfName });
    const parentLink = await within(shelf).findByRole("link", { name: /Parent/ });
    expect(parentLink.getAttribute("data-sidebar-thread-id")).toBe("parent");
    expect(parentLink.getAttribute("aria-current")).toBe("page");
    expect(screen.queryByRole("link", { name: /Child/ })).toBeNull();
    expect(screen.queryByRole("list", { name: "Child threads" })).toBeNull();
    expect(screen.queryByRole("button", { name: /child thread/ })).toBeNull();
  });
});
