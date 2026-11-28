// @vitest-environment jsdom
import { describe, expect, it, vi } from "vitest";
import { act, screen, within } from "@testing-library/react";
import type { PluginSdkApp, PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { renderSlot } from "./test-slot";
import { defaultSidebarSettings, inbox, listProps, loadInboxApp, thread } from "./test-inbox";

vi.mock("sonner", async () => (await import("./test-inbox")).sonnerMock());

await loadInboxApp();

const projects = [{ id: "proj_1", name: "bb", isPersonal: false, href: "", settingsHref: "" }];
const runtime = (
  globalThis as typeof globalThis & {
    __bbPluginRuntime: { pluginSdkApp: PluginSdkApp };
  }
).__bbPluginRuntime.pluginSdkApp;

function renderTree(threads: PluginSidebarThread[], threadDisplay: "full" | "compact-all") {
  return renderSlot(inbox, listProps, {
    sidebarThreads: { status: "ready", projects, threads },
    rpc: {
      getSidebarSettings: () => ({
        ...defaultSidebarSettings,
        threadDisplay,
        inactiveThreadsEnabled: false,
      }),
      listLifecycle: () => ({ rows: [] }),
    },
  });
}

/** bb pushes a new snapshot of the same threads, as when a child's question is answered. */
async function pushThreads(rendered: ReturnType<typeof renderTree>, threads: PluginSidebarThread[]) {
  const useThreads = runtime.experimental_useSidebarThreads;
  let snapshot: ReturnType<typeof useThreads> | undefined;
  const spy = vi.spyOn(runtime, "experimental_useSidebarThreads").mockImplementation((...args) => {
    snapshot ??= { ...useThreads(...args), threads };
    return snapshot;
  });
  const Inbox = inbox.component;
  await act(async () => rendered.rerender(<Inbox {...listProps} />));
  return spy;
}

const row = (title: string) => screen.getByRole("link", { name: title }).closest("li")!;

// T3 Code rolls a live subagent's pending request up to its listed ancestor:
// the parent's status reads exactly as if the parent itself were asking.
describe("a parent whose child waits on the user", () => {
  it.each(["full", "compact-all"] as const)(
    "says Needs you in its status slot until the child is answered (%s)",
    async (threadDisplay) => {
      const now = Date.now();
      const parent = thread({ id: "parent", title: "Parent", updatedAt: now });
      const asking = thread({
        id: "child",
        title: "Child",
        parentThreadId: "parent",
        hasPendingInteraction: true,
        updatedAt: now,
      });
      const rendered = renderTree(
        [parent, asking, thread({ id: "quiet", title: "Quiet", updatedAt: now })],
        threadDisplay,
      );

      await screen.findByRole("link", { name: "Parent" });
      expect(within(row("Parent")).getByLabelText("Needs you").textContent).toBe("Needs you");
      expect(within(row("Quiet")).queryByText("Needs you")).toBeNull();

      const spy = await pushThreads(rendered, [parent, { ...asking, hasPendingInteraction: false }]);
      try {
        expect(within(row("Parent")).queryByText("Needs you")).toBeNull();
        expect(within(row("Parent")).queryByLabelText("Needs you")).toBeNull();
      } finally {
        spy.mockRestore();
      }
    },
  );

  it("outranks the parent's own work, and reaches up from a grandchild", async () => {
    const now = Date.now();
    renderTree(
      [
        thread({
          id: "parent",
          title: "Parent",
          indicator: "runtime",
          updatedAt: now,
        }),
        thread({
          id: "child",
          title: "Child",
          parentThreadId: "parent",
          indicator: "runtime",
          updatedAt: now,
        }),
        thread({
          id: "grandchild",
          title: "Grandchild",
          parentThreadId: "child",
          hasPendingInteraction: true,
          updatedAt: now,
        }),
      ],
      "compact-all",
    );

    await screen.findByRole("link", { name: "Parent" });
    expect(within(row("Parent")).getByLabelText("Needs you")).toBeDefined();
    expect(within(row("Parent")).queryByText(/Working/)).toBeNull();
  });

  it("ignores an archived child's question", async () => {
    const now = Date.now();
    renderTree(
      [
        thread({ id: "parent", title: "Parent", updatedAt: now }),
        thread({
          id: "child",
          title: "Child",
          parentThreadId: "parent",
          hasPendingInteraction: true,
          isArchived: true,
          updatedAt: now,
        }),
      ],
      "full",
    );

    await screen.findByRole("link", { name: "Parent" });
    expect(within(row("Parent")).queryByText("Needs you")).toBeNull();
  });

  // The group's dots count what its hidden rows would say, so a folded
  // project still tells you a child is waiting.
  it("counts as needing you in a collapsed project's alert dots", async () => {
    window.localStorage.setItem("shelves:active-sort:v1", "project");
    window.localStorage.setItem("shelves:project-collapse:v1", JSON.stringify(["proj_1"]));
    const now = Date.now();
    renderTree(
      [
        thread({ id: "parent", title: "Parent", updatedAt: now }),
        thread({ id: "child", title: "Child", parentThreadId: "parent", hasPendingInteraction: true, updatedAt: now }),
        thread({ id: "quiet", title: "Quiet", updatedAt: now }),
      ],
      "full",
    );

    const header = await screen.findByRole("button", { name: "bb (2), 1 need you", expanded: false });
    expect(
      [...header.querySelectorAll("[data-group-alert]")].map((dot) => dot.getAttribute("data-group-alert")),
    ).toEqual(["needs-you"]);
  });

  it("agrees in the hover card, for the parent and the child on the way down", async () => {
    const now = Date.now();
    renderTree(
      [
        thread({ id: "parent", title: "Parent", updatedAt: now }),
        thread({
          id: "child",
          title: "Child",
          parentThreadId: "parent",
          updatedAt: now,
        }),
        thread({
          id: "grandchild",
          title: "Grandchild",
          parentThreadId: "child",
          hasPendingInteraction: true,
          updatedAt: now,
        }),
      ],
      "full",
    );

    const link = await screen.findByRole("link", { name: "Parent" });
    act(() => link.focus());
    const details = await screen.findByRole("dialog", {
      name: "Thread details",
    });
    expect(within(details).getByText("Status: Needs you")).toBeDefined();
    expect(within(details).getByLabelText("Needs you").getAttribute("data-icon")).toBe("CircleQuestion");
    act(() => within(details).getByRole("button", { name: "Subthreads (1)" }).click());
    const subthreads = within(details).getByRole("list", {
      name: "Subthreads",
    });
    expect(subthreads.textContent).toContain("Needs you");
  });
});
