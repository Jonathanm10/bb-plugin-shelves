# Changelog

Shelves started as a fork of [Thread Inbox](https://github.com/ysskrishna/bb-thread-inbox) 0.1.1. That project's changelog holds the earlier history.

## [Unreleased]

### Changed

- Settling or snoozing the open thread opens the row below it on its Pinned, Active or Working shelf, or the row above when it was the last, as Gmail does after an archive. New thread opens only when the shelf has no other row.
- The e2e seeds leave the model to BB's default for Codex instead of naming `gpt-5`, which newer Codex CLIs no longer know. Fixture threads no longer log "Model metadata for `gpt-5` not found", and an opened fixture thread no longer shows it.

### Fixed

- On a phone, settling or snoozing the open thread keeps the sidebar open.
- On a phone, a row's menu and its submenus stay on screen wherever you press. A menu with no room beside the press slides back on screen at full width, as in T3 Code, so long items stay on one line and a submenu can cover part of the menu.

## [0.1.0]

First release under the Shelves name.

### Fixed

- The Snooze button shows the pointer cursor on hover, like Settle.
- Settle marks the settled thread and its settled children read, so a finished thread you never opened stops showing as unread. Undo makes them unread again unless bb recorded a new read since.
- A thread that never started (bb's `pending`, before its first message is sent) no longer counts as working. It gets Snooze, Settle and Archive, automatic settling can settle it once inactive, and its working timer stays off.

### Added

- An open thread with subthreads gets an "Agents · N" button in its header, as T3 Code's Agents. It opens an Agents tab in bb's side panel that lists the subthreads; a click opens one there in a tab of its own, with its conversation and composer, and Cmd or Ctrl-click opens it in the main view.
- Thread cards name the machine a thread runs on, matching T3 Code: the title gets its own line and the machine name leads the metadata line under it, with the pull request and provider glyph at its end. One-line rows (compact cards, Snoozed, Settled) and threads without a machine are unchanged.
- The row's right-click menu shows thread actions that other plugins add, such as bb's thread notifications, each in the section of its group. bb's native thread list's Move to section stays out, because Shelves does not show those sections.

### Changed

- Renamed to Shelves. The plugin ID is `shelves`, the CLI is `bb shelves`, the sidebar provider is `shelves/inbox`, and browser storage keys start with `shelves:`. A Thread Inbox install keeps its own data; the README shows how to copy it over.
- Thread card titles stand out from the project and machine lines, as in T3 Code: the title keeps the full text colour and active or unread titles turn medium weight, while the project and machine drop to 70% of the text colour (4.8:1 contrast in light, 5.3:1 in dark) at one size, with a larger project icon.
- Thread cards take T3 Code's size and spacing: a 14px title on a 20px line (was 13px), 8px above and below the card (was 6px) and 4px between the project and the title (was 2px), for 78px cards (was 71px).
- Settle acts on the click. The 520 ms sweep that played before the request was sent is gone, so the request leaves with the click and the row moves as soon as the server answers (about 30 ms in the scratch browser, was about 540 ms).
- Settle and Snooze take the text colour on hover, as T3 Code's row actions do, with no transition. Settle's lifting check, glow, three sparkles and green are gone, and so is Snooze's orange; with the sparkles went the last hover animation that looped.
- Shelf headers (Pinned, Active, Working, Snoozed, Parked, Settled) are a label and a rule, without an icon.
- Child threads get no badge and no rows under their parent, as subagents in T3 Code: the parent's row stands for them, its hover card lists them, its status says "Needs you" while one of them waits on you (on Snoozed and Parked rows too, and before "failed" in a collapsed group's dots, as T3 Code's folder dot), and it is the active row while one of them is open. The "Show children that need attention" setting went with the rows it kept in view.
- The scratch e2e server renames its machine to "Scratch MacBook", so captures and visual baselines do not contain the developer's hostname.
- The e2e seeds tolerate any provider notification that BB does not map (`provider/unhandled`), so a newer Codex CLI cannot fail them. Agent output and provider errors still fail them.

### Removed

- The tag-release workflow, the "BB compat" workflow, the marketplace listing guide, and the README screenshot gallery. Browser tests now save their captures under the ignored `e2e-artifacts/screenshots/`.
