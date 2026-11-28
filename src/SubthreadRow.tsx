import { useMemo, type MouseEvent } from "react";
import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import { useProviders, useSidebarThreadSplit } from "./bb-sdk";
import { threadDisplayTitle } from "./inbox";
import { ProviderGlyph } from "./ProviderGlyph";
import { StatusGlyph } from "./StatusGlyph";
import { useThreadWithDraft } from "./StatusSlot";
import { withDescendantQuestion } from "./child-status";
import { cn } from "./lib/utils";

/** The status of a hover card and of each subthread, worded once so its glyph and its text agree. */
export function useCardStatus(thread: PluginSidebarThread) {
  const shown = useThreadWithDraft(thread);
  if (thread.hasPendingInteraction) return { label: "Needs you", indicator: "waiting-for-input" } as const;
  return { label: shown.indicatorLabel ?? "Idle", indicator: shown.indicator };
}

/**
 * One subthread in a list: the hover card's and the Agents tab's. bb's link
 * routing opens it in the main view unless `onClick` prevents the default.
 * `descendantAsks` says one of its own subthreads waits on the user, which its
 * status reads as "Needs you" (withDescendantQuestion); the list knows it,
 * because the Agents tab renders outside the sidebar's InboxProvider.
 */
export function SubthreadRow({
  thread,
  descendantAsks,
  onClick,
}: {
  thread: PluginSidebarThread;
  descendantAsks: boolean;
  onClick?: (event: MouseEvent<HTMLAnchorElement>) => void;
}) {
  const { splitProps } = useSidebarThreadSplit(thread.id);
  const { providers } = useProviders();
  const provider = providers.find((entry) => entry.id === thread.providerId);
  const statusThread = useMemo(() => withDescendantQuestion(thread, descendantAsks), [thread, descendantAsks]);
  const status = useCardStatus(statusThread);
  return (
    <a
      href={thread.href}
      aria-label={`Open subthread: ${threadDisplayTitle(thread)}`}
      draggable={false}
      onPointerDown={splitProps.onPointerDown}
      onClick={onClick}
      className={cn(
        "flex w-full min-w-0 items-start gap-2 rounded-sm text-left hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring",
        splitProps.onPointerDown ? "cursor-grab active:cursor-grabbing" : "cursor-pointer",
      )}
    >
      <ProviderGlyph
        providerId={thread.providerId}
        provider={provider ?? null}
        className="mt-px size-3.5 shrink-0 [&_span]:size-3.5"
      />
      <span className="min-w-0 flex-1">
        <span className="line-clamp-2 break-words">{threadDisplayTitle(thread)}</span>
        <span className="flex items-center gap-1 text-[11px] leading-4 text-muted-foreground">
          <span className="truncate">
            {provider?.displayName ?? thread.providerId} · {status.label}
          </span>
          <StatusGlyph indicator={status.indicator} label={null} className="size-2.5" />
        </span>
      </span>
    </a>
  );
}
