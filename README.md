# Shelves

A sidebar for [BB](https://getbb.app) that sorts threads onto shelves: work in progress, results waiting for you, and finished conversations. Its look and behaviour follow [T3 Code](https://github.com/pingdotgg/t3code)'s sidebar.

![Settle a thread, restore it, snooze it, and wake it in Shelves](docs/demo.gif)

The GIF records real interactions in a disposable BB with demo data: Settle, Un-settle, Snooze, Wake, Search.

## Features

| Shelf or action | What it does |
| --- | --- |
| **Working** | Collects running work in a collapsible shelf at the bottom. |
| **Active** | Shows recent results, errors, and questions first. |
| **Settled** | Holds filed conversations, with Un-settle and Undo. |
| **Snooze / Wake** | Defers a conversation until later, or returns it now. |
| **Automatic settling** | Files inactive threads and threads whose pull request was merged or closed. |

Filing never archives or deletes a conversation, stops a runtime, or closes a terminal. Running work, unanswered questions, queues, pins, and live children protect a thread from automatic settling, and new activity brings filed work back.

Search, thread and project creation, notifications, and retries stay BB's own. **Search threads** at the top of the sidebar, or **Cmd/Ctrl+K**, also finds settled conversations.

## Installation

Requires **BB 0.49.0 or newer**.

Install **Shelves** from the plugin marketplace in BB's settings, then make it the sidebar with the second command below. Or do both from the command line:

```sh
bb plugin install git:https://github.com/Jonathanm10/bb-plugin-shelves.git@^0.1.0
bb settings ui set sidebar.threadListProvider shelves/inbox
```

The plugin ID is `shelves` and the CLI is `bb shelves`. Disable other sidebar plugins first, so their background rules do not run alongside this one.

Settings are under **Settings > Shelves**. The defaults are seven days of inactivity before a thread settles, and settling on a merged or closed pull request. The rules run when the sidebar opens and every five minutes on the server.

### Coming from Thread Inbox

Shelves keeps its own data under its own ID. To start it on your settled and snoozed threads and your settings, copy the Thread Inbox database before you install Shelves:

```sh
bb plugin disable bb-thread-inbox
mkdir -p ~/.bb/plugins/shelves
sqlite3 ~/.bb/plugins/bb-thread-inbox/data.db ".backup '$HOME/.bb/plugins/shelves/data.db'"
bb plugin install git:https://github.com/Jonathanm10/bb-plugin-shelves.git@^0.1.0
bb settings ui set sidebar.threadListProvider shelves/inbox
```

The copy replaces any data Shelves already has, so do it before the first install. `~/.bb` is BB's default data directory; use yours if you moved it. Thread Inbox stays installed and disabled, with its data untouched.

Pinned projects, collapsed shelves, and the sort mode are stored in the BB app per plugin and start fresh.

## How it differs from Thread Inbox

- Thread cards follow T3 Code: the title ranks above the project, the machine a thread runs on is named, and the card has T3 Code's size and spacing.
- Settle acts on the click, and Settle and Snooze have a plain hover.
- Shelf headers are a label and a rule, without an icon.
- Settling a thread marks it read.
- The row menu shows the thread actions that other plugins add.

## Development

```sh
git clone https://github.com/Jonathanm10/bb-plugin-shelves.git
cd bb-plugin-shelves
npm ci
npm run check
```

Use Node 22; `mise.toml` pins it. If another Node comes first on your `PATH`, run `PATH="$(mise where node)/bin:$PATH" npm run check`. The [browser guide](e2e/README.md) covers the isolated scratch BB that the browser tests and the demo GIF run on. [AGENTS.md](AGENTS.md) holds the working rules, and [CHANGELOG.md](CHANGELOG.md) the changes.

## More BB plugins by Jonathan M.

- [Machine Balance](https://github.com/Jonathanm10/bb-plugin-machine-balance): starts each new thread on the connected machine with the most free CPU and memory.
- [Hunch](https://github.com/Jonathanm10/bb-plugin-hunch): predicts your next prompt from a fork of the thread's own session.
- [Project Picker](https://github.com/Jonathanm10/bb-plugin-project-picker): Cmd+N opens a searchable project list and starts a new thread in the one you pick.
- [Thread On Branch](https://github.com/Jonathanm10/bb-plugin-thread-on-branch): adds "New thread on `<branch>`" to every thread menu.

## Credits

Shelves is a fork of [Thread Inbox](https://github.com/ysskrishna/bb-thread-inbox) by [Y. Siva Sai Krishna](https://github.com/ysskrishna), who built the sidebar this plugin started from. Thread Inbox is based on [BB Sidebar](https://github.com/yusuf8834/bb-sidebar) by Yusuf Akbulut, which adapts code from [bb-plugin-t3sidebar](https://github.com/SawyerHood/bb-plugin-t3sidebar), with inspiration from [Sidebar Pro](https://github.com/kr3t3n/bb-plugin-sidebar-pro) and [T3 Code](https://github.com/pingdotgg/t3code). The working glyph's pulse keyframes come from T3 Code.

## License

MIT. [LICENSE](LICENSE) keeps the copyright notices of the inherited code beside mine.
