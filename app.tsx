// A readable Working, Active, and Settled sidebar. Native BB owns search,
// project creation, and notifications; this plugin owns filing and presentation.
import { definePluginApp } from "@get-bb/plugin-sdk/app";
import "./src/theme.css";
import { ThreadInbox } from "./src/ThreadInbox";
import { ParentChip } from "./src/ParentChip";
import { SidebarSettings } from "./src/SidebarSettings";
import { registerThreadHeaderAction } from "./src/bb-sdk";
import { registerSnoozeCommands } from "./src/lib/snooze-commands";
import { Icon } from "./src/components/Icon";
import {
  AGENTS_ICON,
  AGENTS_TAB,
  AGENT_TAB,
  AgentTab,
  AgentsTab,
  useHasSubthreads,
  useSubthreadCounts,
} from "./src/Agents";

export default definePluginApp((app) => {
  app.slots.settingsSection({
    id: "sidebar-settings",
    component: SidebarSettings,
  });

  app.slots.experimental_threadList({
    id: "inbox",
    title: "Shelves",
    description: "Readable Working, Active, and Settled with snooze and automatic filing.",
    component: ThreadInbox,
  });

  // An open child thread names its parent here. The list gives a child no row
  // of its own, so this chip is the way back up from the child's own page.
  registerThreadHeaderAction(app.slots, {
    id: "parent",
    title: "Parent thread",
    component: ParentChip,
  });

  // Subthreads live in the thread, as T3 Code's subagents do: an "Agents"
  // button in its header opens the list in the side panel, and each subthread
  // opens there in a tab of its own.
  app.experimental_icons.register({
    name: AGENTS_ICON,
    component: ({ className }) => <Icon name="Workflow" className={className} aria-hidden />,
  });

  app.slots.experimental_tab({
    ...AGENTS_TAB,
    title: "Agents",
    icon: AGENTS_ICON,
    layout: "padded",
    useVisible: useHasSubthreads,
    component: AgentsTab,
  });

  app.slots.experimental_tab({
    ...AGENT_TAB,
    title: "Subthread",
    icon: AGENTS_ICON,
    layout: "flush",
    useVisible: useHasSubthreads,
    component: AgentTab,
    // Opened from the panel's launcher, with no subthread picked: show the list.
    run: ({ experimental_panel }) => {
      experimental_panel.openTab({ tab: AGENTS_TAB });
    },
  });

  app.slots.experimental_threadAction({
    id: "agents",
    title: "Agents",
    icon: AGENTS_ICON,
    group: "shelves-agents",
    placement: "header",
    useData: useSubthreadCounts,
    item: ({ thread, data, experimental_panel }) => {
      const count = data.get(thread.id) ?? 0;
      if (count === 0) return null;
      return {
        label: `Agents · ${count}`,
        icon: AGENTS_ICON,
        run: () => {
          experimental_panel.toggleTab({ tab: AGENTS_TAB });
        },
      };
    },
  });

  // Palette commands act on the thread in view, so a thread can be snoozed
  // without finding its row.
  registerSnoozeCommands(app.commands);
});
