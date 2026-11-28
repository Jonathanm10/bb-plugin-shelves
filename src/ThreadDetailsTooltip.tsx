import { useProviders, useSidebarThreads } from "./bb-sdk";
import { useEffect, useId, useState, type ReactElement } from "react";
import { useRpc, type PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import type { threadInboxRpcContract } from "./contract";
import { ThreadHoverCard } from "./components/ThreadHoverCard";
import { threadDisplayTitle } from "./inbox";
import { Icon, type IconName } from "./components/Icon";
import { ProviderGlyph } from "./ProviderGlyph";
import { machineIconName } from "./ThreadMetadata";
import { StatusGlyph } from "./StatusGlyph";
import { useStatusThread, useThreadRowStatus } from "./StatusSlot";
import { StillThreadStatusGlyph } from "./StillThreadStatusGlyph";
import { ProjectFavicon } from "./ProjectFavicon";
import { projectIconUrl } from "./project-icons";
import { subthreadsOf, useChildThreadDisplay } from "./ChildThreadDisplay";
import { SubthreadRow, useCardStatus } from "./SubthreadRow";
import { useInboxEnvironment } from "./InboxContext";

export function ThreadDetailsTooltip({
  thread,
  disabled,
  isOpen = false,
  children,
}: {
  thread: PluginSidebarThread;
  disabled: boolean;
  /** The thread is open in bb. That also looks it up: touch screens never open the card. */
  isOpen?: boolean;
  children: ReactElement;
}) {
  const { providers } = useProviders();
  const provider = providers.find((entry) => entry.id === thread.providerId);
  const { projects, threads } = useSidebarThreads();
  const { call } = useRpc<typeof threadInboxRpcContract>();
  const [open, setOpen] = useState(false);
  const [subthreadsExpanded, setSubthreadsExpanded] = useState(false);
  const subthreadsId = useId();
  const [execution, setExecution] = useState<{
    model: string;
    modelDisplayName?: string;
    reasoningLabel?: string;
    reasoningLevel: string;
  }>({ model: "Loading…", reasoningLevel: "" });
  const visible = open && !disabled;
  const modelLabel = execution.modelDisplayName || execution.model;
  // Labels come from bb: the model's catalog entry, then the provider's levels.
  const effortLabel =
    execution.reasoningLabel ||
    provider?.reasoningLevels?.find((level) => level.id === execution.reasoningLevel)?.label ||
    execution.reasoningLevel;
  const modelIncludesReasoning = [execution.reasoningLevel, effortLabel].some(
    (label) =>
      label &&
      (modelLabel.toLowerCase().endsWith(` ${label.toLowerCase()}`) ||
        modelLabel.toLowerCase().endsWith(` (${label.toLowerCase()})`)),
  );
  const reasoningLabel = modelIncludesReasoning ? "" : effortLabel;
  const executionLabel = [modelLabel, reasoningLabel].filter(Boolean).join(" ");

  useEffect(() => {
    setSubthreadsExpanded(false);
    if (!visible) return;
    let cancelled = false;
    setExecution({ model: "Loading…", reasoningLevel: "" });
    void call("getThreadExecutionDetails", { threadId: thread.id }).then(
      (details) => {
        if (!cancelled) {
          setExecution(details ?? { model: "Not set", reasoningLevel: "" });
        }
      },
      () => {
        if (!cancelled) setExecution({ model: "Unavailable", reasoningLevel: "" });
      },
    );
    return () => {
      cancelled = true;
    };
  }, [call, thread.id, visible]);

  const { sort: childSort } = useChildThreadDisplay();
  const statusThread = useStatusThread(thread);
  const { askingParentIds } = useInboxEnvironment();
  const status = useCardStatus(statusThread);
  const rowStatus = useThreadRowStatus(statusThread);
  const project = projects.find((entry) => entry.id === thread.projectId);
  const isWorktree = thread.environment?.isWorktree === true;
  const subthreads = visible ? subthreadsOf(threads, thread.id, childSort) : [];
  const label = (
    <div className="flex flex-col gap-2">
      <div className="line-clamp-2 break-words text-xs font-semibold leading-4 text-popover-foreground">
        {threadDisplayTitle(thread)}
      </div>
      <div className="flex flex-col gap-1.5 text-xs leading-4 text-muted-foreground">
        {project ? (
          <div className="flex items-center gap-2">
            <ProjectFavicon src={projectIconUrl(project.id)} name={project.name} />
            <span className="truncate">
              <span className="sr-only">Project: </span>
              {project.name}
            </span>
          </div>
        ) : null}
        {thread.host ? (
          <DetailRow icon={machineIconName(thread.host.name)} label="Machine" value={thread.host.name} />
        ) : null}
        {thread.environment?.branchName ? (
          <DetailRow
            icon={isWorktree ? "FolderGit" : "GitBranch"}
            label={isWorktree ? "Worktree branch" : "Branch"}
            value={thread.environment.branchName}
          />
        ) : null}
        <div className="flex items-center gap-2">
          <span className="relative flex size-3.5 shrink-0 items-center justify-center">
            <ProviderGlyph
              providerId={thread.providerId}
              provider={provider ?? null}
              className="size-3.5 [&_span]:size-3.5"
            />
            {status.indicator !== "none" ? (
              <span className="absolute -bottom-1 -right-1 rounded-full bg-popover">
                <StatusGlyph indicator={status.indicator} label={status.label} className="size-2.5" />
              </span>
            ) : null}
          </span>
          <span className="min-w-0 flex-1 truncate" title={executionLabel}>
            <span className="sr-only">Model: </span>
            {modelLabel}
            {reasoningLabel ? (
              <>
                {" "}
                <span className="sr-only">Reasoning: </span>
                {reasoningLabel}
              </>
            ) : null}
          </span>
        </div>
        <span className="sr-only">Status: {status.label}</span>
        {rowStatus ? (
          // Another plugin's row status, spelled out: the row only has room for its glyph.
          <div className="flex items-center gap-2">
            <span className="flex size-3.5 shrink-0 items-center justify-center">
              <StillThreadStatusGlyph indicator="none" rowStatus={rowStatus} size="compact" />
            </span>
            <span className="min-w-0 flex-1 truncate">{rowStatus.label}</span>
          </div>
        ) : null}
        {subthreads.length > 0 ? (
          <div className="flex min-w-0 flex-col gap-1.5">
            <button
              type="button"
              aria-expanded={subthreadsExpanded}
              aria-controls={subthreadsExpanded ? subthreadsId : undefined}
              onClick={(event) => {
                event.stopPropagation();
                setSubthreadsExpanded((expanded) => !expanded);
              }}
              className="pointer-events-auto flex items-center gap-2 rounded-sm text-left hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            >
              <Icon name="Workflow" className="size-3.5 shrink-0" aria-hidden />
              <span>Subthreads ({subthreads.length})</span>
              <Icon
                name={subthreadsExpanded ? "ChevronUp" : "ChevronDown"}
                className="ml-auto size-3 shrink-0"
                aria-hidden
              />
            </button>
            {subthreadsExpanded ? (
              <ul
                id={subthreadsId}
                aria-label="Subthreads"
                className="pointer-events-auto flex max-h-[min(12rem,30dvh)] flex-col gap-1.5 overflow-y-auto"
              >
                {subthreads.map((child) => (
                  <li key={child.id} className="min-w-0 pl-5">
                    <SubthreadRow
                      thread={child}
                      descendantAsks={askingParentIds.has(child.id)}
                      onClick={() => setOpen(false)}
                    />
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );

  return (
    <ThreadHoverCard content={label} open={visible} onOpenChange={setOpen}>
      {children}
    </ThreadHoverCard>
  );
}

function DetailRow({ icon, label, value }: { icon: IconName; label: string; value: string }) {
  return (
    <div className="flex items-center gap-2">
      <Icon name={icon} className="size-3.5 shrink-0" aria-hidden />
      <span className="truncate" title={value}>
        <span className="sr-only">{label}: </span>
        {value}
      </span>
    </div>
  );
}
