// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { renderSlot } from "./test-slot";
import { inbox, defaultSidebarSettings, thread, listProps, loadInboxApp, rowLinks, startDrag } from "./test-inbox";

vi.mock("sonner", async () => (await import("./test-inbox")).sonnerMock());

await loadInboxApp();

const savedProjectOrder = () => JSON.parse(window.localStorage.getItem("shelves:project-order:v1") ?? "null");

describe("ThreadInbox", () => {
  describe("moving projects as a whole", () => {
    // These cover lone-thread slots, which only exist with the grouping off.
    beforeEach(() => window.localStorage.setItem("shelves:single-thread-project-grouping:v1", "false"));

    it("keeps only the active row in a collapsed project, however urgent a hidden tree is", async () => {
      window.localStorage.setItem("shelves:active-sort:v1", "project");
      window.localStorage.setItem("shelves:project-collapse:v1", JSON.stringify(["web"]));
      const rendered = renderSlot(
        inbox,
        { ...listProps, activeThreadId: "b" },
        {
          sidebarThreads: {
            status: "ready",
            threads: [
              thread({ id: "a", projectId: "web", title: "Attention root", updatedAt: Date.now() }),
              thread({ id: "b", projectId: "web", title: "Active root", updatedAt: Date.now() }),
              thread({ id: "child", projectId: "web", parentThreadId: "a", title: "Child" }),
              thread({ id: "grandchild", projectId: "web", parentThreadId: "child", title: "Grandchild" }),
              thread({
                id: "deep",
                projectId: "web",
                parentThreadId: "grandchild",
                title: "Queued failed leaf",
                queuedWork: "failed",
              }),
            ],
            projects: [{ id: "web", name: "Web", isPersonal: false, href: "", settingsHref: "" }],
          },
          rpc: {
            getSidebarSettings: () => defaultSidebarSettings,
            listLifecycle: () => ({ rows: [] }),
            listInboxOrder: () => ({ inboxThreadIds: ["a", "b", "child", "grandchild", "deep"] }),
          },
        },
      );
      await waitFor(() => expect(rendered.rpcCalls.some((call) => call.method === "getSidebarSettings")).toBe(true));
      const active = screen.getByRole("region", { name: "Active" });
      await waitFor(() =>
        expect(rowLinks(active).map((row) => row.getAttribute("aria-label"))).toEqual(["Active root"]),
      );
      expect(within(active).getByRole("button", { name: "Web (2)", expanded: false })).toBeDefined();
      expect(within(active).queryByText("Queued failed leaf")).toBeNull();
      expect(rendered.rpcCalls.filter((call) => call.method.startsWith("reorder"))).toEqual([]);
    });

    it("keeps each project's slot while its threads settle and come back", async () => {
      window.localStorage.setItem("shelves:active-sort:v1", "project");
      const settledRow = (threadId: string) => ({
        threadId,
        settledAt: Date.now(),
        snoozedUntil: null,
        snoozedAt: null,
      });
      let lifecycleRows: Array<Omit<ReturnType<typeof settledRow>, "settledAt"> & { settledAt: number | null }> = [];
      const rows = [
        thread({ id: "w1", projectId: "web", title: "Web one", updatedAt: Date.now() }),
        thread({ id: "x", projectId: "api", title: "Loose X", updatedAt: Date.now() }),
        thread({ id: "y", projectId: "zed", title: "Loose Y", updatedAt: Date.now() }),
        thread({ id: "w2", projectId: "web", title: "Web two", updatedAt: Date.now() }),
      ];
      const rendered = renderSlot(inbox, listProps, {
        sidebarThreads: {
          status: "ready",
          threads: rows,
          projects: ["web", "api", "zed", "new"].map((id) => ({
            id,
            name: id[0]!.toUpperCase() + id.slice(1),
            isPersonal: false,
            href: "",
            settingsHref: "",
          })),
        },
        rpc: {
          getSidebarSettings: () => defaultSidebarSettings,
          listLifecycle: () => ({ rows: lifecycleRows }),
          listInboxOrder: () => ({ inboxThreadIds: ["w1", "x", "y", "w2"] }),
        },
      });
      const active = await screen.findByRole("region", { name: "Active" });
      const layout = () =>
        [...active.querySelectorAll("[aria-label]")]
          .map((element) => element.getAttribute("aria-label"))
          .filter((label) => /^(Web|Api|Zed|New) \(|^(Web one|Web two|Loose X|Loose Y|New one)$/.test(label ?? ""));
      const settle = async (...threadIds: string[]) => {
        lifecycleRows = threadIds.map(settledRow);
        await rendered.behavior.experimental_invalidateRpc(["lifecycle"]);
      };
      await waitFor(() => expect(layout()).toEqual(["Web (2)", "Web one", "Web two", "Loose X", "Loose Y"]));
      await waitFor(() => expect(savedProjectOrder()).toEqual(["web", "api", "zed"]));

      // The project's first thread leaves: its other thread keeps the slot.
      await settle("w1");
      await waitFor(() => expect(layout()).toEqual(["Web two", "Loose X", "Loose Y"]));
      // And it comes back to the same place.
      await settle();
      await waitFor(() => expect(layout()).toEqual(["Web (2)", "Web one", "Web two", "Loose X", "Loose Y"]));
      // A project with nothing in Active keeps its slot for when it returns.
      await settle("x");
      await waitFor(() => expect(layout()).toEqual(["Web (2)", "Web one", "Web two", "Loose Y"]));
      await settle();
      await waitFor(() => expect(layout()).toEqual(["Web (2)", "Web one", "Web two", "Loose X", "Loose Y"]));

      // A project new to the view starts at the top.
      rows.push(thread({ id: "n1", projectId: "new", title: "New one", createdAt: Date.now(), updatedAt: Date.now() }));
      // The fake has no thread-snapshot driver; a lifecycle change re-renders the inbox.
      lifecycleRows = [{ threadId: "n1", settledAt: null, snoozedUntil: null, snoozedAt: null }];
      await rendered.behavior.experimental_invalidateRpc(["lifecycle"]);
      await waitFor(() => expect(layout()).toEqual(["New one", "Web (2)", "Web one", "Web two", "Loose X", "Loose Y"]));
      await waitFor(() => expect(savedProjectOrder()).toEqual(["new", "web", "api", "zed"]));
      expect(rendered.rpcCalls.filter((call) => call.method.startsWith("reorder"))).toEqual([]);
    });

    function renderProjects(onReorder: (ids: string[]) => void) {
      window.localStorage.setItem("shelves:active-sort:v1", "project");
      const storedIds = ["w1", "x", "w2", "y"];
      return renderSlot(inbox, listProps, {
        sidebarThreads: {
          status: "ready",
          threads: [
            thread({ id: "w1", projectId: "web", title: "Web one" }),
            thread({ id: "x", projectId: "api", title: "Loose X" }),
            thread({ id: "w2", projectId: "web", title: "Web two" }),
            thread({ id: "y", projectId: "zed", title: "Loose Y" }),
          ],
          projects: [
            { id: "web", name: "Web", isPersonal: false, href: "", settingsHref: "" },
            { id: "api", name: "Api", isPersonal: false, href: "", settingsHref: "" },
            { id: "zed", name: "Zed", isPersonal: false, href: "", settingsHref: "" },
          ],
        },
        rpc: {
          listLifecycle: () => ({ rows: [] }),
          listInboxOrder: () => ({ inboxThreadIds: storedIds }),
          reorderInbox: (input) => {
            const parsed = input as { inboxThreadIds: string[] };
            onReorder(parsed.inboxThreadIds);
            return { inboxThreadIds: parsed.inboxThreadIds };
          },
        },
      });
    }

    it("drags a project header past a lone thread, taking its threads along", async () => {
      let saved: string[] | null = null;
      renderProjects((ids) => (saved = ids));
      const header = await screen.findByRole("button", { name: "Web (2)" });
      const target = screen.getByText("Loose Y").closest("li")!;
      startDrag(header, target).drop();

      await waitFor(() => expect(savedProjectOrder()).toEqual(["api", "zed", "web"]));
      expect(saved).toBeNull();
      // The drag must not also toggle the project it started on.
      expect(header.getAttribute("aria-expanded")).toBe("true");
    });

    it("moves a lone thread over a whole project from the keyboard", async () => {
      let saved: string[] | null = null;
      renderProjects((ids) => (saved = ids));
      const card = await screen.findByRole("link", { name: "Loose X" });
      fireEvent.keyDown(card, { key: "ArrowUp", altKey: true });
      await waitFor(() => expect(savedProjectOrder()).toEqual(["api", "web", "zed"]));
      expect(saved).toBeNull();
    });

    it("moves a project header from the keyboard", async () => {
      let saved: string[] | null = null;
      renderProjects((ids) => (saved = ids));
      const header = await screen.findByRole("button", { name: "Web (2)" });
      fireEvent.keyDown(header, { key: "ArrowDown", altKey: true });
      await waitFor(() => expect(savedProjectOrder()).toEqual(["api", "web", "zed"]));
      expect(saved).toBeNull();
    });

    it("reorders inside a project without moving the project", async () => {
      let saved: string[] | null = null;
      renderProjects((ids) => (saved = ids));
      const card = await screen.findByRole("link", { name: "Web two" });
      await waitFor(() => expect(localStorage.getItem("shelves:inbox-order-cache:v1")).not.toBeNull());
      fireEvent.keyDown(card, { key: "ArrowUp", altKey: true });
      // The project's threads swap within the slots they already held.
      await waitFor(() => expect(saved).toEqual(["w2", "x", "w1", "y"]));
    });
  });
});
