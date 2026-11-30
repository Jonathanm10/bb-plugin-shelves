// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { renderSlot } from "./test-slot";
import {
  inbox,
  defaultSidebarSettings,
  SETTLED_NOTHING,
  thread,
  listProps,
  toastMocks,
  parkingActions,
  parkFromMenu,
  loadInboxApp,
} from "./test-inbox";

vi.mock("sonner", async () => (await import("./test-inbox")).sonnerMock());

await loadInboxApp();

describe("row context menu", () => {
  describe.each(parkingActions)("%s navigation", (action) => {
    it("updates another thread from the context menu without changing the open thread", async () => {
      let settled: string | null = null;
      const rendered = renderSlot(
        inbox,
        { ...listProps, activeThreadId: "open" },
        {
          sidebarThreads: {
            status: "ready",
            threads: [
              thread({ id: "thr_settle", title: "Settle from menu" }),
              thread({ id: "open", title: "Stay here" }),
            ],
            projects: [{ id: "proj_1", name: "bb", isPersonal: false, href: "", settingsHref: "" }],
          },
          rpc: {
            listLifecycle: () => ({ rows: [] }),
            [action]: (input) => {
              settled = (input as { threadId: string }).threadId;
              return { ok: true, reclaim: SETTLED_NOTHING };
            },
          },
        },
      );

      await parkFromMenu(await screen.findByText("Settle from menu"), action);
      await waitFor(() => expect(settled).toBe("thr_settle"));
      await waitFor(() => expect(toastMocks.success).toHaveBeenCalled());
      expect([
        ...rendered.navigateCalls,
        ...rendered.linkCalls,
        ...rendered.sdkCalls,
        ...rendered.splitSourceCalls,
        ...rendered.threadActionCalls,
      ]).toEqual([]);
    });

    // bb routes the row's link, which keeps the row's saved Full Screen; toThread would clear it.
    it.each([
      ["the Active row below the open thread", "a1", "a2", "full"],
      ["the Active row above when the open thread is Active's last", "a3", "a2", "full"],
      ["the Pinned row below a Pinned open thread", "p1", "p2", "full"],
      ["the Pinned row above when the open thread is Pinned's last", "p2", "p1", "full"],
      ["the compact Active row below the open thread", "a1", "a2", "compact-all"],
    ])("opens %s through its link, and keeps the drawer open", async (_label, open, next, threadDisplay) => {
      let navigated = 0;
      const rendered = renderSlot(
        inbox,
        { ...listProps, activeThreadId: open, onNavigate: () => (navigated += 1) },
        {
          sidebarThreads: {
            status: "ready",
            threads: [
              thread({ id: "p1", title: "p1", isPinned: true }),
              thread({ id: "p2", title: "p2", isPinned: true }),
              thread({ id: "a1", title: "a1", createdAt: 30 }),
              thread({ id: "a2", title: "a2", createdAt: 20 }),
              thread({ id: "a3", title: "a3", createdAt: 10 }),
            ],
            projects: [{ id: "proj_1", name: "bb", isPersonal: false, href: "", settingsHref: "" }],
          },
          rpc: {
            getSidebarSettings: () => ({ ...defaultSidebarSettings, inactiveThreadsEnabled: false, threadDisplay }),
            listLifecycle: () => ({ rows: [] }),
            [action]: () => ({ ok: true, reclaim: SETTLED_NOTHING }),
          },
        },
      );

      const rows = (name: string) =>
        within(screen.getByRole("region", { name }))
          .getAllByRole("link")
          .map((link) => link.getAttribute("aria-label"));
      await waitFor(() => expect(rows("Pinned")).toEqual(["p1", "p2"]));
      expect(rows("Active")).toEqual(["a1", "a2", "a3"]);
      const folded = () =>
        screen.getByRole("link", { name: open }).closest("[data-parent-card]")?.classList.contains("h-8");
      await waitFor(() => expect(folded()).toBe(threadDisplay === "compact-all"));

      await parkFromMenu(await screen.findByText(open), action);
      await waitFor(() =>
        expect(rendered.linkCalls).toEqual([{ href: `/projects/proj_1/threads/${next}`, split: false }]),
      );
      expect(rendered.navigateCalls).toEqual([]);
      expect(navigated).toBe(0);
    });

    it("acknowledges a woke row it opens, as a click does", async () => {
      const now = Date.now();
      const acknowledged: string[] = [];
      const rendered = renderSlot(
        inbox,
        { ...listProps, activeThreadId: "a1" },
        {
          sidebarThreads: {
            status: "ready",
            threads: [
              thread({ id: "a1", title: "a1", createdAt: 20 }),
              thread({ id: "a2", title: "a2", createdAt: 10 }),
            ],
            projects: [{ id: "proj_1", name: "bb", isPersonal: false, href: "", settingsHref: "" }],
          },
          rpc: {
            listLifecycle: () => ({
              rows: [{ threadId: "a2", settledAt: null, snoozedUntil: now - 1, snoozedAt: now - 60_000 }],
            }),
            acknowledgeWake: (input) => {
              acknowledged.push((input as { threadId: string }).threadId);
              return { ok: true };
            },
            [action]: () => ({ ok: true, reclaim: SETTLED_NOTHING }),
          },
        },
      );

      await screen.findByRole("button", { name: "Dismiss Woke marker" });
      await parkFromMenu(await screen.findByText("a1"), action);
      await waitFor(() => expect(rendered.linkCalls).toEqual([{ href: "/projects/proj_1/threads/a2", split: false }]));
      await waitFor(() => expect(acknowledged).toEqual(["a2"]));
    });

    it.each([
      ["Active", false],
      ["Pinned", true],
    ])(
      "starts a new thread in the project when the open thread is %s's only row, and keeps the drawer open",
      async (_label, isPinned) => {
        let navigated = 0;
        const rendered = renderSlot(
          inbox,
          { ...listProps, activeThreadId: "current", onNavigate: () => (navigated += 1) },
          {
            sidebarThreads: {
              status: "ready",
              threads: [
                thread({ id: "current", title: "Current", isPinned }),
                ...(isPinned
                  ? [thread({ id: "a1", title: "a1" })]
                  : [thread({ id: "p1", title: "p1", isPinned: true })]),
              ],
              projects: [{ id: "proj_1", name: "bb", isPersonal: false, href: "", settingsHref: "" }],
            },
            rpc: {
              listLifecycle: () => ({ rows: [] }),
              [action]: () => ({ ok: true, reclaim: SETTLED_NOTHING }),
            },
          },
        );

        await parkFromMenu(await screen.findByText("Current"), action);
        await waitFor(() =>
          expect(rendered.navigateCalls).toEqual([
            { method: "toCompose", options: { projectId: "proj_1", focusPrompt: true } },
          ]),
        );
        expect(navigated).toBe(0);
      },
    );
  });
});
