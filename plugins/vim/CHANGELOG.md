# Changelog

## Unreleased

- The mode badges, the Which-Key popup, jump hints and their font follow your theme instead of fixed colours.

## [0.4.0]

- **Archive sessions**: `<Leader> A` archives the session you are in (Pi Roam's `pi.sessions.archive`, confirmed with `Enter`), and `dd` on a focused sidebar row archives that row through its own menu.

## [0.3.0]

- **Agent request & dialog keyboard navigation**: jump to open agent `ask`/approval requests with `g r` or `<Leader> q` (`gefersonhess.vim.focus-request`), step between choices and controls with `j`/`k`/`h`/`l`/`gg`/`G`, toggle options with `Space`, safely pick-then-submit with `Enter`, frame text inputs until `i`/`a` is pressed, and step out of fields with `Esc` / `Ctrl+[`.
- **Count prefixes (`5j`, `3w`, `2dd`, `d2w`, `2}`)**: numeric count prefixes in both Composer Normal/Visual modes and transcript/sidebar/file-tree navigation, displayed live in the mode badge.
- **Insert-mode quick escape preference (`jk` / `kj` / `jj`)**: configurable under **Your preferences → Preferences → Vim** alongside `Esc` and `Ctrl+[`.
- **Stronger Jump Hints (`f` / `<Leader> o`)**: scopes hints to the topmost modal overlay when open, filters out covered elements via `document.elementFromPoint`, adds menu/radio/checkbox/combobox/summary targets, and dispatches a full `pointerdown → mousedown → pointerup → mouseup → click` sequence on activation.
- **Menus, Sidebar, File Tree, Message Jumps & Terminal Escape**:
  - `{` / `}` (`gefersonhess.vim.prev-message` / `gefersonhess.vim.next-message`) jumps between messages in the conversation.
  - `Ctrl+j`/`Ctrl+k` and `Ctrl+n`/`Ctrl+p` navigate command menus, comboboxes, and dialogs; `j`/`k`/`h`/`l`/`gg`/`G` navigate menus, the sidebar (`[data-coding-sidebar]`), and the file tree (`[data-files-rows]`).
  - `Ctrl+\ Ctrl+n` (`gefersonhess.vim.leave-terminal`) leaves the terminal to Normal mode, and a floating corner mode badge shows when no composer is visible or when inside the terminal.

## [0.2.0]

- Add configurable **Leader key** (`Space`, `,`, `\`, `;`) and **Insert-mode leader chord** (`Ctrl+Space`, `Ctrl+;`, `Alt+Space`, or `Disabled`) under **Your preferences → Preferences → Vim**.
- Derive Which-Key popup and Leader chords dynamically from Pi Roam's live `Commands` + `KeyRules` registry so custom bindings in the Keyboard Shortcuts UI or `keybindings.json` work automatically.
- Expose all Vim scroll, navigation, and Annotate actions as rebindable Pi Roam `Command`s (`gefersonhess.vim.scroll-*`, `gefersonhess.vim.annotate-*`, `gefersonhess.vim.edit-keybindings`).
- Integrate with `pedroklein.annotate`: toggle Pinpoint mode (`m` / `<Leader>d`), open Notes review (`<Leader>D`), quick-pick note kinds (`c/r/d/x/q/?`) on the selection bar or Pinpoint target, and cycle note kinds in the editor with `Tab` / `Shift+Tab`.
- Automatically enter `INSERT` mode when clicking or focusing the composer box.
- Add global project/workstream/repo switcher (`<Leader>w` / `<Leader>.`) and status-prioritized session switcher (`Waiting` → `Working` → `Idle`).

## [0.1.0]

- Initial release with Composer Vim mode, transcript navigation, jump hints, Which-Key leader overlay, and side-pane toggle commands.
