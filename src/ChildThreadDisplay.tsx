import { createContext, useContext, useMemo } from "react";
import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { childThreadSortOf, type ChildThreadSort, type SidebarSettingsValues } from "./sidebar-settings";

/** How child threads are ordered wherever they appear: shelf placement and hover cards. */
export interface ChildThreadDisplay {
  sort: ChildThreadSort;
}

export const ChildThreadDisplayContext = createContext<ChildThreadDisplay>({
  sort: childThreadSortOf(null),
});

export function useChildThreadDisplay(): ChildThreadDisplay {
  return useContext(ChildThreadDisplayContext);
}

/** The context value for one surface, stable while its inputs are. */
export function useChildThreadDisplayValue(settings: SidebarSettingsValues | null): ChildThreadDisplay {
  const { field, direction } = childThreadSortOf(settings);
  return useMemo(() => ({ sort: { field, direction } }), [field, direction]);
}

function compareChildThreads(sort: ChildThreadSort): (left: PluginSidebarThread, right: PluginSidebarThread) => number {
  const key = sort.field === "activity" ? "updatedAt" : "createdAt";
  const sign = sort.direction === "descending" ? -1 : 1;
  return (left, right) =>
    sign * (left[key] - right[key] || left.createdAt - right.createdAt || left.id.localeCompare(right.id));
}

/** Each parent's unarchived children, in the saved child sort. */
export function childThreadsByParent(
  threads: readonly PluginSidebarThread[],
  sort: ChildThreadSort = childThreadSortOf(null),
): ReadonlyMap<string, readonly PluginSidebarThread[]> {
  const result = new Map<string, PluginSidebarThread[]>();
  for (const thread of threads) {
    if (thread.isArchived || !thread.parentThreadId) continue;
    const siblings = result.get(thread.parentThreadId) ?? [];
    siblings.push(thread);
    result.set(thread.parentThreadId, siblings);
  }
  for (const siblings of result.values()) {
    siblings.sort(compareChildThreads(sort));
  }
  return result;
}

/** One thread's unarchived children, in the saved child sort. */
export function subthreadsOf(
  threads: readonly PluginSidebarThread[],
  parentId: string,
  sort: ChildThreadSort = childThreadSortOf(null),
): PluginSidebarThread[] {
  return threads
    .filter((child) => !child.isArchived && child.parentThreadId === parentId && child.id !== parentId)
    .sort(compareChildThreads(sort));
}
