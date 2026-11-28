import {
  createContext,
  useContext,
  useMemo,
  type Context,
  type ReactNode,
  type Dispatch,
  type SetStateAction,
} from "react";
import type { PluginSidebarThread } from "@get-bb/plugin-sdk/app";
import type { useSidebarThreads } from "./bb-sdk";
import type { SidebarProvider } from "./ProviderGlyph";
import { DEFAULT_SIDEBAR_SETTINGS, type SidebarSettingsValues } from "./sidebar-settings";
import type { ConfiguredSnoozePreset } from "./lifecycle";
import type { LifecycleApi } from "./useLifecycle";
import type { ShelfExpansionState } from "./ThreadInboxView";
import { ListAnimationContext, type ListAnimationController } from "./useListMotion";
import { ProjectColorsProvider } from "./ProjectColors";
import { WorkingSinceContext } from "./useWorkingSince";
import type { WorkingSince } from "./working-since";
import { ChildThreadDisplayContext, type ChildThreadDisplay } from "./ChildThreadDisplay";
import type { ActiveSortMode } from "./inbox-layout";
import type { useRenamingShelfLocks } from "./useRenamingShelfLocks";

interface InboxContextInputs {
  providerById: ReadonlyMap<string, SidebarProvider>;
  projectNameById: ReadonlyMap<string, string>;
  projects: ReturnType<typeof useSidebarThreads>["projects"];
  sidebarSettings: SidebarSettingsValues | null;
  snoozePresets: readonly ConfiguredSnoozePreset[];
  lifecycle: LifecycleApi;
  childrenByParentId: ReadonlyMap<string, readonly PluginSidebarThread[]>;
  /** Threads with a descendant waiting on the user (threadsWithAskingDescendants). */
  askingParentIds: ReadonlySet<string>;
  /** The row standing for the open thread: itself, or its nearest listed ancestor. */
  activeListThreadId: string | null;
  now: number;
  onNavigate: () => void;
  settleThread: (thread: PluginSidebarThread) => void;
  snoozeThread: (thread: PluginSidebarThread, until: number) => void;
  setRenamingShelfLocks: ReturnType<typeof useRenamingShelfLocks>[1];
  setScope: Dispatch<SetStateAction<string[]>>;
  setExpandedShelves: Dispatch<SetStateAction<ShelfExpansionState>>;
  setActiveSortMode: Dispatch<SetStateAction<ActiveSortMode>>;
  setSettledLimit: Dispatch<SetStateAction<number>>;
  toggleProjectCollapse: (projectId: string) => void;
}

/** Shared inbox values have separate identities for data, handlers, and activity. */
export function useInboxContextValues({
  providerById,
  projectNameById,
  projects,
  sidebarSettings,
  snoozePresets,
  lifecycle,
  childrenByParentId,
  askingParentIds,
  activeListThreadId,
  now,
  onNavigate,
  settleThread,
  snoozeThread,
  setRenamingShelfLocks,
  setScope,
  setExpandedShelves,
  setActiveSortMode,
  setSettledLimit,
  toggleProjectCollapse,
}: InboxContextInputs) {
  const environment = useMemo(
    () => ({
      providerById,
      projectNameById,
      projects,
      sidebarSettings,
      snoozePresets,
      lifecycle,
      childrenByParentId,
      askingParentIds,
    }),
    [
      providerById,
      projectNameById,
      projects,
      sidebarSettings,
      snoozePresets,
      lifecycle,
      childrenByParentId,
      askingParentIds,
    ],
  );
  const actions = useMemo(
    () => ({
      onNavigate,
      settleThread,
      snoozeThread,
      setRenamingShelfLocks,
      setScope,
      setExpandedShelves,
      setActiveSortMode,
      setSettledLimit,
      toggleProjectCollapse,
      acknowledgeWake: (threadId: string) => void lifecycle.acknowledgeWake(threadId),
    }),
    [
      onNavigate,
      settleThread,
      snoozeThread,
      setRenamingShelfLocks,
      setScope,
      setExpandedShelves,
      setActiveSortMode,
      setSettledLimit,
      toggleProjectCollapse,
      lifecycle,
    ],
  );
  const activity = useMemo(() => ({ activeListThreadId, now }), [activeListThreadId, now]);
  return { environment, actions, activity };
}

type InboxValues = ReturnType<typeof useInboxContextValues>;
const InboxEnvironmentContext = createContext<InboxValues["environment"] | null>(null);
const InboxActionsContext = createContext<InboxValues["actions"] | null>(null);
const InboxActivityContext = createContext<InboxValues["activity"] | null>(null);

export function InboxProvider({
  value,
  listAnimationController,
  workingSince,
  childDisplay,
  children,
}: {
  value: InboxValues;
  listAnimationController: ListAnimationController;
  workingSince: WorkingSince;
  childDisplay: ChildThreadDisplay;
  children: ReactNode;
}) {
  const { sidebarSettings, projects } = value.environment;
  const projectIds = useMemo(() => projects.map((project) => project.id), [projects]);
  return (
    <ListAnimationContext.Provider value={listAnimationController}>
      <ProjectColorsProvider
        enabled={sidebarSettings?.projectColorsEnabled === true}
        display={sidebarSettings?.projectColorDisplay ?? DEFAULT_SIDEBAR_SETTINGS.projectColorDisplay}
        projectIds={projectIds}
      >
        <WorkingSinceContext.Provider value={workingSince}>
          <ChildThreadDisplayContext.Provider value={childDisplay}>
            <InboxEnvironmentContext.Provider value={value.environment}>
              <InboxActionsContext.Provider value={value.actions}>
                <InboxActivityContext.Provider value={value.activity}>{children}</InboxActivityContext.Provider>
              </InboxActionsContext.Provider>
            </InboxEnvironmentContext.Provider>
          </ChildThreadDisplayContext.Provider>
        </WorkingSinceContext.Provider>
      </ProjectColorsProvider>
    </ListAnimationContext.Provider>
  );
}

function useRequiredContext<T>(context: Context<T | null>): T {
  const value = useContext(context);
  if (value === null) throw new Error("Inbox consumers must be inside InboxProvider");
  return value;
}

export function useInboxEnvironment() {
  return useRequiredContext(InboxEnvironmentContext);
}

export function useInboxActions() {
  return useRequiredContext(InboxActionsContext);
}

export function useInboxActivity() {
  return useRequiredContext(InboxActivityContext);
}
