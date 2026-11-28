// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { loadPluginApp, type RenderSlotOptions } from "@get-bb/plugin-sdk/testing/app";
import type {
  ExperimentalPanelController,
  ExperimentalThreadTabProps,
  PluginSidebarThread,
  PluginThreadActionItemInput,
} from "@get-bb/plugin-sdk/app";
import { renderSlot } from "./test-slot";
import { sidebarThread as thread } from "./test-fixtures";
import {
  AGENT_TAB,
  AGENTS_TAB,
  AgentTab,
  AgentsTab,
  subthreadCounts,
  useConfirmedNoSubthreads,
  useHasSubthreads,
} from "./Agents";

const app = await loadPluginApp(() => import("../app"));
const agentsTab = app.tabs.find((tab) => tab.id === "agents")!;
const agentTab = app.tabs.find((tab) => tab.id === "agent")!;
const headerAction = app.threadActions.find((action) => action.id === "agents")!;

const parent = thread({ id: "thr_parent", title: "Parent" });
const child = (id: string, title: string, at: number) =>
  thread({
    id,
    title,
    parentThreadId: "thr_parent",
    createdAt: at,
    updatedAt: at,
    href: `/projects/proj_1/threads/${id}`,
  });
const older = child("thr_older", "Older child", 1);
const newer = child("thr_newer", "Newer child", 2);
const archived = thread({ id: "thr_gone", title: "Archived child", parentThreadId: "thr_parent", isArchived: true });
const threads = [parent, older, newer, archived];

const tabProps: ExperimentalThreadTabProps = { threadId: "thr_parent", environment: null };

function options(list: PluginSidebarThread[], extra: RenderSlotOptions = {}): RenderSlotOptions {
  return {
    ...extra,
    sidebarThreads: {
      status: "ready",
      threads: list,
      projects: [{ id: "proj_1", name: "bb", isPersonal: false, href: "", settingsHref: "" }],
    },
  };
}

function headerItem(target: PluginSidebarThread, panel: Partial<ExperimentalPanelController> = {}) {
  return headerAction.item({
    thread: target,
    data: subthreadCounts(threads),
    experimental_panel: panel,
  } as unknown as PluginThreadActionItemInput<unknown>);
}

afterEach(cleanup);

describe("Agents header button", () => {
  it("shows on the open thread's header only", () => {
    expect(headerAction.placement).toBe("header");
  });

  it("counts a parent's unarchived subthreads", () => {
    expect(headerItem(parent)?.label).toBe("Agents · 2");
  });

  it("is absent on a thread without subthreads", () => {
    expect(headerItem(older)).toBeNull();
  });

  it("toggles the Agents tab in the side panel", () => {
    const toggleTab = vi.fn(() => true);
    void headerItem(parent, { toggleTab })?.run({ requestRename: () => undefined });
    expect(toggleTab).toHaveBeenCalledWith({ tab: AGENTS_TAB });
  });
});

describe("Agents tabs", () => {
  function Visible(props: ExperimentalThreadTabProps) {
    return <span>{useHasSubthreads(props) ? "visible" : "hidden"}</span>;
  }

  it("show on a thread with subthreads", () => {
    expect(agentsTab.useVisible).toBe(useHasSubthreads);
    expect(agentTab.useVisible).toBe(useHasSubthreads);
    renderSlot({ component: Visible }, tabProps, options(threads));
    expect(screen.getByText("visible")).toBeTruthy();
  });

  it("stay while the thread list loads, so a selected Agents tab keeps its place", () => {
    renderSlot({ component: Visible }, tabProps, {
      sidebarThreads: { status: "loading", threads: [], projects: [] },
    });
    expect(screen.getByText("visible")).toBeTruthy();
  });

  it("hide on a thread once bb counts no subthreads for it", async () => {
    const count = vi.fn(async () => ({ total: 0 }));
    renderSlot({ component: Visible }, tabProps, options([parent, archived], { sdk: { threads: { count } } }));
    expect(screen.getByText("visible")).toBeTruthy();
    expect(await screen.findByText("hidden")).toBeTruthy();
    expect(count).toHaveBeenCalledWith({ parentThreadId: "thr_parent" });
  });

  it("stay when a cached list misses a child bb still counts", async () => {
    const count = vi.fn(async () => ({ total: 1 }));
    renderSlot({ component: Visible }, tabProps, options([parent], { sdk: { threads: { count } } }));
    await waitFor(() => expect(count).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.getByText("visible")).toBeTruthy();
  });

  it("stay when bb fails to count", async () => {
    const count = vi.fn(async () => {
      throw new Error("503");
    });
    renderSlot({ component: Visible }, tabProps, options([parent], { sdk: { threads: { count } } }));
    await waitFor(() => expect(count).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.getByText("visible")).toBeTruthy();
  });

  it("forget an earlier zero once a child shows, and wait for a fresh count", async () => {
    let release: (total: number) => void = () => undefined;
    const count = vi
      .fn()
      .mockResolvedValueOnce({ total: 0 })
      .mockImplementationOnce(() => new Promise((resolve) => (release = (total) => resolve({ total }))));
    function Confirmed({ check }: { check: boolean }) {
      return <span>{useConfirmedNoSubthreads("thr_parent", check) ? "none" : "unconfirmed"}</span>;
    }
    const rendered = renderSlot(
      { component: Confirmed },
      { check: true },
      options([parent], { sdk: { threads: { count } } }),
    );
    expect(await screen.findByText("none")).toBeTruthy();
    // A child shows in the list, then goes again while the next count is out.
    rendered.rerender(<Confirmed check={false} />);
    expect(screen.getByText("unconfirmed")).toBeTruthy();
    rendered.rerender(<Confirmed check />);
    expect(screen.getByText("unconfirmed")).toBeTruthy();
    await act(async () => release(1));
    expect(screen.getByText("unconfirmed")).toBeTruthy();
    expect(count).toHaveBeenCalledTimes(2);
  });

  it("ignore a count still in flight from before a child showed", async () => {
    const releases: Array<(total: number) => void> = [];
    const count = vi.fn(
      () => new Promise<{ total: number }>((resolve) => releases.push((total) => resolve({ total }))),
    );
    function Confirmed({ check }: { check: boolean }) {
      return <span>{useConfirmedNoSubthreads("thr_parent", check) ? "none" : "unconfirmed"}</span>;
    }
    const rendered = renderSlot(
      { component: Confirmed },
      { check: true },
      options([parent], { sdk: { threads: { count } } }),
    );
    rendered.rerender(<Confirmed check={false} />);
    rendered.rerender(<Confirmed check />);
    expect(count).toHaveBeenCalledTimes(2);
    await act(async () => releases[0]!(0));
    expect(screen.getByText("unconfirmed")).toBeTruthy();
    await act(async () => releases[1]!(0));
    expect(screen.getByText("none")).toBeTruthy();
  });
});

describe("Agents tab", () => {
  it("is the registered fixed tab", () => {
    expect(agentsTab.component).toBe(AgentsTab);
    expect(agentTab.component).toBe(AgentTab);
  });

  it("lists the unarchived subthreads in the saved child order, oldest first by default", () => {
    renderSlot({ component: AgentsTab }, tabProps, options(threads));
    const list = screen.getByRole("list", { name: "Agents" });
    expect(
      within(list)
        .getAllByRole("link")
        .map((link) => link.getAttribute("aria-label")),
    ).toEqual(["Open subthread: Older child", "Open subthread: Newer child"]);
  });

  it("opens a clicked subthread in a side panel tab of its own", () => {
    const openTab = vi.fn(() => true);
    const rendered = renderSlot(
      { component: AgentsTab },
      tabProps,
      options(threads, { experimental_panel: { openTab } }),
    );
    fireEvent.click(screen.getByRole("link", { name: "Open subthread: Older child" }));
    expect(openTab).toHaveBeenCalledWith({ tab: AGENT_TAB, params: { threadId: "thr_older" }, title: "Older child" });
    expect(rendered.linkCalls).toEqual([]);
  });

  it("opens a modifier-clicked subthread in the main view", () => {
    const openTab = vi.fn(() => true);
    const rendered = renderSlot(
      { component: AgentsTab },
      tabProps,
      options(threads, { experimental_panel: { openTab } }),
    );
    fireEvent.click(screen.getByRole("link", { name: "Open subthread: Older child" }), { metaKey: true });
    fireEvent.click(screen.getByRole("link", { name: "Open subthread: Newer child" }), { ctrlKey: true });
    expect(openTab).not.toHaveBeenCalled();
    // Not bb's split pane, which its link routing gives a modifier click.
    expect(rendered.linkCalls).toEqual([]);
    expect(rendered.navigateCalls).toEqual([
      expect.objectContaining({ threadId: "thr_older" }),
      expect.objectContaining({ threadId: "thr_newer" }),
    ]);
  });

  it("falls back to the main view when bb declines the panel tab", () => {
    const rendered = renderSlot({ component: AgentsTab }, tabProps, options(threads));
    fireEvent.click(screen.getByRole("link", { name: "Open subthread: Older child" }));
    expect(rendered.linkCalls).toEqual([{ href: older.href, split: false }]);
  });

  it("says it is loading until the thread list is ready", () => {
    renderSlot({ component: AgentsTab }, tabProps, {
      sidebarThreads: { status: "loading", threads: [], projects: [] },
    });
    expect(screen.getByText("Loading subthreads…")).toBeTruthy();
  });

  it("says so when every subthread is archived", () => {
    renderSlot({ component: AgentsTab }, tabProps, options([parent, archived]));
    expect(screen.getByText("No subthreads.")).toBeTruthy();
  });
});

describe("Subthread tab", () => {
  it("shows the subthread's conversation in the side panel presentation", () => {
    renderSlot({ component: AgentTab }, { ...tabProps, params: { threadId: "thr_older" } }, options(threads));
    const chat = screen.getByTestId("bb-thread-chat");
    expect(chat.getAttribute("data-thread-id")).toBe("thr_older");
    expect(chat.getAttribute("data-variant")).toBe("compact");
  });

  it("shows the list when opened without a subthread", () => {
    renderSlot({ component: AgentTab }, { ...tabProps, params: null }, options(threads));
    expect(screen.getByRole("list", { name: "Agents" })).toBeTruthy();
  });

  it("opens the Agents tab from the panel's launcher", () => {
    const openTab = vi.fn(() => true);
    const run = agentTab.run as (context: { experimental_panel: Partial<ExperimentalPanelController> }) => void;
    run({ ...tabProps, experimental_panel: { openTab } });
    expect(openTab).toHaveBeenCalledWith({ tab: AGENTS_TAB });
  });
});
