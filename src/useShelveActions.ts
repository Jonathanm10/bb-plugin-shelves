import { useCallback, useRef } from "react";
import { useBbNavigate, type PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { advanceToRow } from "./lib/row-advance";
import type { LifecycleApi } from "./useLifecycle";
import { useSnoozeCommands } from "./useSnoozeCommands";

const ROW_LINK = "[data-sidebar-thread-shortcut-target]";

/**
 * The row actions that file a thread away, plus the palette commands that run
 * through them. Filing the open thread opens the next row on its Pinned,
 * Active or Working shelf, or the previous one when it was the last, as Gmail
 * does after an archive; with neither, New thread. The mobile drawer stays
 * open: filing is not opening a thread.
 */
export function useShelveActions({
  threads,
  scope,
  lifecycle,
  activeThreadId,
}: {
  threads: readonly PluginSidebarThread[];
  scope: readonly string[];
  lifecycle: LifecycleApi;
  activeThreadId: string | null;
}) {
  const navigate = useBbNavigate();
  const activeThreadIdRef = useRef(activeThreadId);
  activeThreadIdRef.current = activeThreadId;

  const parkActiveThread = useCallback(
    async (thread: PluginSidebarThread, mutation: () => Promise<boolean>) => {
      // Read before filing: the row leaves its shelf once the mutation lands.
      const next = lifecycle.shelfFor(thread) === "active" ? rowNeighbour(shelfRowIds(thread.id), thread.id) : null;
      const parked = await mutation();
      if (!parked || activeThreadIdRef.current !== thread.id) return;

      const link = next ? rowLink(next) : undefined;
      if (link) advanceToRow(link);
      else navigate.toCompose({ projectId: thread.projectId, focusPrompt: true });
    },
    [navigate, lifecycle],
  );

  const settleThread = useCallback(
    (thread: PluginSidebarThread) => void parkActiveThread(thread, () => lifecycle.settle(thread.id)),
    [parkActiveThread, lifecycle],
  );
  const snoozeThread = useCallback(
    (thread: PluginSidebarThread, until: number) =>
      void parkActiveThread(thread, () => lifecycle.snooze(thread.id, until)),
    [parkActiveThread, lifecycle],
  );
  useSnoozeCommands(threads, scope, lifecycle, snoozeThread);

  return { settleThread, snoozeThread };
}

/** The row below `threadId`, else the row above, else null. */
function rowNeighbour(order: readonly string[], threadId: string): string | null {
  const index = order.indexOf(threadId);
  if (index === -1) return null;
  return order[index + 1] ?? order[index - 1] ?? null;
}

/** The thread ids of the rows on `threadId`'s shelf, in the order bb numbers its jump shortcuts. */
function shelfRowIds(threadId: string): string[] {
  const shelf = rowLink(threadId)?.closest("[data-shelf]");
  if (!shelf) return [];
  return [...shelf.querySelectorAll<HTMLElement>(ROW_LINK)].flatMap((link) => link.dataset.sidebarThreadId ?? []);
}

function rowLink(threadId: string): HTMLElement | undefined {
  return [...document.querySelectorAll<HTMLElement>(ROW_LINK)].find(
    (link) => link.dataset.sidebarThreadId === threadId,
  );
}
