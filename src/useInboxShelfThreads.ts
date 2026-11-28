import { useMemo } from "react";
import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import type { LifecycleApi } from "./useLifecycle";
import {
  filterByProjects,
  hideChildrenOfVisibleParents,
  partitionPinned,
  sortByCreatedAtDescending,
  sortSettledThreads,
  visibleInboxThreads,
} from "./inbox";
import { activeRepresentativeThreadId } from "./inbox-layout";
import { threadNeedsAttention } from "./child-status";
import { isWorkingTree } from "./working-tree";
import { useWorkingForDisplay } from "./StatusSlot";

interface InboxShelfThreadsOptions {
  activeThreadId: string | null;
  /** Threads with a descendant waiting on the user. */
  askingParentIds: ReadonlySet<string>;
  childrenByParentId: ReadonlyMap<string, readonly PluginSidebarThread[]>;
  lifecycle: LifecycleApi;
  renamingShelfLocks: ReadonlyMap<string, "active" | "working">;
  scope: readonly string[];
  threads: readonly PluginSidebarThread[];
  workingShelfEnabled: boolean;
}

export function useInboxShelfThreads({
  activeThreadId,
  askingParentIds,
  childrenByParentId,
  lifecycle,
  renamingShelfLocks,
  scope,
  threads,
  workingShelfEnabled,
}: InboxShelfThreadsOptions) {
  const isWorking = useWorkingForDisplay();
  return useMemo(() => {
    const allVisible = visibleInboxThreads(threads);
    const scoped = filterByProjects(allVisible, scope);
    // A child has no row while its parent is on screen: the parent's row
    // stands for it. An orphan whose parent is not on screen stays here.
    const visible = hideChildrenOfVisibleParents(scoped);
    const active: typeof visible = [];
    const onParkedShelf: typeof visible = [];
    const onSnoozeShelf: typeof visible = [];
    const onSettledShelf: typeof visible = [];
    for (const thread of visible) {
      const shelf = lifecycle.shelfFor(thread);
      if (shelf === "parked") onParkedShelf.push(thread);
      else if (shelf === "snoozed") onSnoozeShelf.push(thread);
      else if (shelf === "settled") onSettledShelf.push(thread);
      else active.push(thread);
    }
    const split = partitionPinned(active);
    // A child's question has no row of its own, so the tree answers for it
    // in Active, as it would for the parent's own question.
    const activeUnpinned: typeof split.inbox = [];
    const working: typeof split.inbox = [];
    for (const thread of split.inbox) {
      const lockedShelf = renamingShelfLocks.get(thread.id);
      const needsAttention = threadNeedsAttention(thread) || askingParentIds.has(thread.id);
      if (lockedShelf === "active") {
        activeUnpinned.push(thread);
        continue;
      }
      if (lockedShelf === "working" && workingShelfEnabled && !needsAttention && !lifecycle.wokeFor(thread)) {
        working.push(thread);
        continue;
      }
      // A thread with work running anywhere under it waits on the Working
      // shelf, unless it just woke from a snooze: that is news for Active.
      // A child's question is news too, however long the parent sat idle.
      if (
        workingShelfEnabled &&
        !lifecycle.wokeFor(thread) &&
        isWorkingTree(thread, childrenByParentId.get(thread.id) ?? [], childrenByParentId, isWorking)
      ) {
        working.push(thread);
      } else {
        activeUnpinned.push(thread);
      }
    }
    const allSplit = partitionPinned(allVisible);
    return {
      activeListThreadId: activeRepresentativeThreadId(threads, activeThreadId, visible),
      // BB supplies pinned rows in the user's persisted pin order.
      pinnedBase: split.pinned,
      inboxBase: sortByCreatedAtDescending(activeUnpinned),
      workingBase: sortByCreatedAtDescending(working),
      // Keep a global order behind project-scoped and parked views. Child and
      // parked rows are included because they can become visible later; a
      // reorder elsewhere must not silently discard their old slot.
      allPinnedBase: allSplit.pinned,
      allInboxBase: sortByCreatedAtDescending(allSplit.inbox),
      parked: sortSettledThreads(onParkedShelf, lifecycle.parkedAtFor),
      // Soonest wake first: "what comes back next" is the shelf's question.
      snoozed: [...onSnoozeShelf].sort(
        (left, right) => (lifecycle.wakeAtFor(left) ?? 0) - (lifecycle.wakeAtFor(right) ?? 0),
      ),
      settled: sortSettledThreads(onSettledShelf, lifecycle.settledAtFor),
    };
  }, [
    activeThreadId,
    askingParentIds,
    childrenByParentId,
    isWorking,
    lifecycle,
    renamingShelfLocks,
    scope,
    threads,
    workingShelfEnabled,
  ]);
}
