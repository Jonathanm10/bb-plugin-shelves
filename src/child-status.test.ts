import { describe, expect, it } from "vitest";
import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { childStatusKind, childSubtree, threadsWithAskingDescendants } from "./child-status";
import { sidebarThread as thread } from "./test-fixtures";
import { isThreadWorkingForDisplay } from "./working-tree";

const working = (candidate: PluginSidebarThread) => isThreadWorkingForDisplay(candidate, null);
const kind = (candidate: PluginSidebarThread) => childStatusKind(candidate, working);

describe("childStatusKind", () => {
  it("ranks failure over a raised hand over done over working", () => {
    expect(kind(thread({ indicator: "unread-error", hasPendingInteraction: true }))).toBe("failed");
    expect(kind(thread({ queuedWork: "failed", hasPendingInteraction: true }))).toBe("failed");
    expect(kind(thread({ hasPendingInteraction: true }))).toBe("needs-you");
    expect(kind(thread({ indicator: "waiting-for-input" }))).toBe("needs-you");
    expect(kind(thread({ indicator: "unread-success" }))).toBe("done");
    expect(
      kind(
        thread({
          indicator: "plan-mode",
          activity: { workflows: 0, backgroundAgents: 0, backgroundCommands: 0, planMode: 1 },
        }),
      ),
    ).toBe("working");
    expect(kind(thread({ indicator: "draft" }))).toBeNull();
    expect(kind(thread())).toBeNull();
  });
});

describe("childSubtree", () => {
  it("adds visible grandchildren after each child", () => {
    const a = thread({ id: "a" });
    const b = thread({ id: "b" });
    const aa = thread({ id: "aa", parentThreadId: "a" });
    const ab = thread({ id: "ab", parentThreadId: "a", isArchived: true });
    const byParent = new Map([["a", [aa, ab]]]);
    expect(childSubtree([a, b], byParent).map((row) => row.id)).toEqual(["a", "aa", "b"]);
  });
});

describe("full child subtree", () => {
  it("descends past the grandchildren", () => {
    const c = thread({ id: "c" });
    const g = thread({ id: "g", parentThreadId: "c" });
    const gg = thread({ id: "gg", parentThreadId: "g" });
    const subtree = childSubtree(
      [c],
      new Map([
        ["c", [g]],
        ["g", [gg]],
      ]),
    );
    expect(subtree.map((row) => row.id)).toEqual(["c", "g", "gg"]);
  });

  it("stops archived branches and visits cyclic/duplicate DTOs once in sibling order", () => {
    const c = thread({ id: "c" });
    const g = thread({ id: "g" });
    const archived = thread({ id: "archived", isArchived: true });
    const hidden = thread({ id: "hidden", indicator: "unread-error" });
    const sibling = thread({ id: "sibling" });
    const map = new Map([
      ["c", [g, archived, sibling]],
      ["g", [c]],
      ["archived", [hidden]],
    ]);
    expect(childSubtree([c, sibling], map).map((row) => row.id)).toEqual(["c", "g", "sibling"]);
  });
});

describe("threadsWithAskingDescendants", () => {
  it("marks every ancestor of a child that waits on the user", () => {
    const threads = [
      thread({ id: "root" }),
      thread({ id: "child", parentThreadId: "root", indicator: "runtime" }),
      thread({ id: "grandchild", parentThreadId: "child", hasPendingInteraction: true }),
      thread({ id: "sibling", parentThreadId: "root" }),
      thread({ id: "other" }),
      thread({ id: "other-child", parentThreadId: "other", indicator: "waiting-for-input" }),
    ];
    expect([...threadsWithAskingDescendants(threads)].sort()).toEqual(["child", "other", "root"]);
  });

  it("ignores archived askers and stops at archived ancestors and cycles", () => {
    expect(
      threadsWithAskingDescendants([
        thread({ id: "root" }),
        thread({ id: "archived-asker", parentThreadId: "root", hasPendingInteraction: true, isArchived: true }),
      ]).size,
    ).toBe(0);
    expect([
      ...threadsWithAskingDescendants([
        thread({ id: "root" }),
        thread({ id: "archived", parentThreadId: "root", isArchived: true }),
        thread({ id: "asker", parentThreadId: "archived", hasPendingInteraction: true }),
      ]),
    ]).toEqual([]);
    expect(
      [
        ...threadsWithAskingDescendants([
          thread({ id: "a", parentThreadId: "b" }),
          thread({ id: "b", parentThreadId: "a", hasPendingInteraction: true }),
        ]),
      ].sort(),
    ).toEqual(["a"]);
  });
});
