# Changelog

## [0.2.0]

- Add configurable **Leader key** (`Space`, `,`, `\`, `;`) and **Insert-mode leader chord** (`Ctrl+Space`, `Ctrl+;`, `Alt+Space`, or `Disabled`) under **Your preferences → Preferences → Vim**.
- Derive Which-Key popup and Leader chords dynamically from Pi Roam's live `Commands` + `KeyRules` registry so custom bindings in the Keyboard Shortcuts UI or `keybindings.json` work automatically.
- Expose all Vim scroll, navigation, and Annotate actions as rebindable Pi Roam `Command`s (`gefersonhess.vim.scroll-*`, `gefersonhess.vim.annotate-*`, `gefersonhess.vim.edit-keybindings`).
- Integrate with `pedroklein.annotate`: toggle Pinpoint mode (`m` / `<Leader>d`), open Notes review (`<Leader>D`), quick-pick note kinds (`c/r/d/x/q/?`) on the selection bar or Pinpoint target, and cycle note kinds in the editor with `Tab` / `Shift+Tab`.
- Automatically enter `INSERT` mode when clicking or focusing the composer box.
- Add global project/workstream/repo switcher (`<Leader>w` / `<Leader>.`) and status-prioritized session switcher (`Waiting` → `Working` → `Idle`).

## [0.1.0]

- Initial release with Composer Vim mode, transcript navigation, jump hints, Which-Key leader overlay, and side-pane toggle commands.
