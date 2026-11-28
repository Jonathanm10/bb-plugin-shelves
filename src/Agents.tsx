// A thread's subthreads, where T3 Code keeps its subagents: in the thread, not
// in the sidebar. The header's "Agents" button opens the Agents tab in bb's
// side panel; a subthread picked there opens in a panel tab of its own, and a
// modifier click opens it in the main view.
import { useEffect, useMemo, useState, type MouseEvent } from "react";
import {
  ThreadChat,
  useBbNavigate,
  useSdk,
  type ExperimentalPanelController,
  type ExperimentalThreadTabProps,
  type JsonValue,
  type PluginSidebarThread,
} from "@get-bb/plugin-sdk/app";
import { useAppPanel, useSidebarThreads } from "./bb-sdk";
import { subthreadsOf, useChildThreadDisplayValue } from "./ChildThreadDisplay";
import { threadsWithAskingDescendants } from "./child-status";
import { threadDisplayTitle } from "./inbox";
import { SubthreadRow } from "./SubthreadRow";
import { useSidebarSettings } from "./useSidebarSettings";

export const AGENTS_ICON = "shelves-agents";

export const AGENTS_TAB = { id: "agents", context: { kind: "thread" }, availability: "fixed" } as const;
export const AGENT_TAB = { id: "agent", context: { kind: "thread" }, availability: "action" } as const;

/** How many unarchived subthreads each thread has. */
export function subthreadCounts(threads: readonly PluginSidebarThread[]): ReadonlyMap<string, number> {
  const counts = new Map<string, number>();
  for (const thread of threads) {
    if (thread.isArchived || !thread.parentThreadId || thread.parentThreadId === thread.id) continue;
    counts.set(thread.parentThreadId, (counts.get(thread.parentThreadId) ?? 0) + 1);
  }
  return counts;
}

export function useSubthreadCounts(): ReadonlyMap<string, number> {
  const { threads } = useSidebarThreads();
  return useMemo(() => subthreadCounts(threads), [threads]);
}

/**
 * The Agents tabs show on a thread that has subthreads, and until bb confirms
 * it has none: a tab hidden for a moment loses its place as the selected tab,
 * and bb keeps another one selected once it comes back. The sidebar list can
 * say "ready" from a cached snapshot that misses a new child, so an empty
 * answer from it is checked with a count from the server.
 */
export function useHasSubthreads({ threadId }: ExperimentalThreadTabProps): boolean {
  const { status } = useSidebarThreads();
  const listed = (useSubthreadCounts().get(threadId) ?? 0) > 0;
  const confirmedNone = useConfirmedNoSubthreads(threadId, status === "ready" && !listed);
  return listed || !confirmedNone;
}

// One count per thread at a time, however many tabs ask.
const pendingCounts = new Map<string, Promise<number>>();

function countSubthreads(sdk: ReturnType<typeof useSdk>, threadId: string): Promise<number> {
  const pending = pendingCounts.get(threadId);
  if (pending) return pending;
  const request = sdk.threads
    .count({ parentThreadId: threadId })
    .then(({ total }) => total)
    .finally(() => pendingCounts.delete(threadId));
  pendingCounts.set(threadId, request);
  return request;
}

/**
 * Whether bb counted no subthreads for the thread since the list last showed
 * one. A child showing in the list forgets an earlier zero, so the next empty
 * list waits for a fresh count.
 */
export function useConfirmedNoSubthreads(threadId: string, check: boolean): boolean {
  const sdk = useSdk();
  const [answer, setAnswer] = useState<{ threadId: string; total: number } | null>(null);
  useEffect(() => {
    if (!check) {
      setAnswer(null);
      return;
    }
    let current = true;
    countSubthreads(sdk, threadId).then(
      (total) => current && setAnswer({ threadId, total }),
      // Only a successful zero hides the tabs: a failed count keeps them, and
      // the Agents tab says "No subthreads." if the list has none.
      () => undefined,
    );
    return () => {
      current = false;
    };
  }, [sdk, threadId, check]);
  return check && answer?.threadId === threadId && answer.total === 0;
}

function agentThreadIdOf(params: JsonValue | null): string | null {
  if (typeof params !== "object" || params === null || Array.isArray(params)) return null;
  const { threadId } = params as { threadId?: unknown };
  return typeof threadId === "string" && threadId.length > 0 ? threadId : null;
}

function openAgentTab(panel: ExperimentalPanelController, thread: PluginSidebarThread): boolean {
  return panel.openTab({ tab: AGENT_TAB, params: { threadId: thread.id }, title: threadDisplayTitle(thread) });
}

/** The fixed Agents tab: the open thread's subthreads. */
export function AgentsTab({ threadId }: ExperimentalThreadTabProps) {
  const { status, threads } = useSidebarThreads();
  const { sort } = useChildThreadDisplayValue(useSidebarSettings());
  const panel = useAppPanel();
  const navigate = useBbNavigate();
  const subthreads = subthreadsOf(threads, threadId, sort);
  const askingParentIds = useMemo(() => threadsWithAskingDescendants(threads), [threads]);

  if (status !== "ready") {
    return (
      <p className="text-xs text-muted-foreground">
        {status === "loading" ? "Loading subthreads…" : "Couldn't load subthreads."}
      </p>
    );
  }
  if (subthreads.length === 0) {
    return <p className="text-xs text-muted-foreground">No subthreads.</p>;
  }

  function openInPanel(event: MouseEvent<HTMLAnchorElement>, thread: PluginSidebarThread) {
    if (event.button !== 0 || event.shiftKey || event.altKey) return;
    // Cmd or Ctrl-click opens the main view, as in T3 Code. bb's link routing
    // would open a split pane for it instead.
    if (event.metaKey || event.ctrlKey) {
      event.preventDefault();
      navigate.toThread(thread.id);
      return;
    }
    if (openAgentTab(panel, thread)) event.preventDefault();
  }

  return (
    <ul aria-label="Agents" className="flex flex-col gap-2.5 text-xs">
      {subthreads.map((thread) => (
        <li key={thread.id} className="min-w-0">
          <SubthreadRow
            thread={thread}
            descendantAsks={askingParentIds.has(thread.id)}
            onClick={(event) => openInPanel(event, thread)}
          />
        </li>
      ))}
    </ul>
  );
}

/** One subthread's conversation, in a side panel tab. */
export function AgentTab(props: ExperimentalThreadTabProps & { params: JsonValue | null }) {
  const agentThreadId = agentThreadIdOf(props.params);
  if (agentThreadId === null) {
    return (
      <div className="p-3">
        <AgentsTab {...props} />
      </div>
    );
  }
  return <ThreadChat threadId={agentThreadId} variant="compact" />;
}
