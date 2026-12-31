# pi-roam-plugins

Portable Pi Roam plugins by `@gefersonhess`. See what each one does, with pictures, at
**[gefersonhess.github.io/pi-roam-plugins](https://gefersonhess.github.io/pi-roam-plugins/)**.

![Workbench layout in Pi Roam](plugins/workbench/images/workbench.webp)

## Plugins

| Plugin | Folder | Description |
| :--- | :--- | :--- |
| **`gefersonhess.vim`** | [`plugins/vim`](plugins/vim/README.md) | Modal Vim editing in the composer, transcript navigation (`j/k`, `Ctrl+u/d`, `gg/G`, `H/L`), home-row jump hints (`f`), a live Which-Key leader popup (`<Space>` / `Ctrl+Space`), global session & project switchers, side-pane toggles, and `pedroklein.annotate` integration. |
| **`gefersonhess.workbench`** | [`plugins/workbench`](plugins/workbench/README.md) | Wide conversation column, full-width left-accented user prompts, quiet code fences, compact inline file links and Neovim-style multi-pane focus signal. |
| **`gefersonhess.agents`** | [`plugins/agents`](plugins/agents/README.md) | A panel at the foot of the sidebar that always shows your conversations and whether each is blocked, working, done or idle, by project or by priority. |
| **`gefersonhess.headline`** | [`plugins/headline`](plugins/headline/README.md) | Names each conversation by what will be done in it, in a few words, and keeps it in sight above the chat. |
| **`gefersonhess.lsp`** | [`plugins/lsp`](plugins/lsp/README.md) | Language server diagnostics, hover, definition, references, and document symbols backed by `lsp.json` (`gopls`, `vtsls`, `pyright`, `rust-analyzer`). |
| **`gefersonhess.markdown`** | [`plugins/markdown`](plugins/markdown/README.md) | A Markdown editor for `.md` files on a machine: saves as you type, watches and merges outside changes, Write/Both/Read with a preview, properties, outline, find, `[[` links to notes and Pi sessions, Vim mode with a vimrc, and Jira blocks. |
| **`gefersonhess.vault`** | [`plugins/vault`](plugins/vault/README.md) | An Obsidian-style Markdown vault in Pi: TaskNotes tasks on a board and a matrix, open meeting action items, notes, a tag provenance explorer, templates, and a chat per note with the note open beside it. |
| **`gefersonhess.github`** | [`plugins/github`](plugins/github/README.md) | One GitHub connector for `github.com` and Enterprise hosts: tokens from Vault or a login-shell variable, kept server-side, with rate limits and a connection test in Settings. |

---

## Installation

In Pi: **Plugins → Add plugin → `git:github.com/gefersonhess/pi-roam-plugins`**, or from a shell:

```sh
pi-roam plugin install git:github.com/gefersonhess/pi-roam-plugins
```

This installs all eight plugins (`Vim`, `Workbench`, `Agents`, `Headline`, `Markdown`, `Vault`, `LSP`, `GitHub`) and checks for updates from `main`. Turn off any plugin you don't want on the Plugins page, or with `pi-roam plugin off gefersonhess.<name>`.

Pi refuses this while one of these plugins is installed from a local folder, so remove any folder sources or symlinks first. Your data stays.

---

## Configuring Keybindings (`gefersonhess.vim`)

Every command and motion registered by `gefersonhess.vim` is a native Pi Roam `Command`, and the Which-Key popup (`<Space>` / `Ctrl+Space`) automatically reflects your live effective keybindings:

1. **In the UI (No JSON required)**:
   - Press **`<Space> ?`** (or **`Ctrl+Space ?`**) from anywhere, or open **Your preferences → Keyboard shortcuts** (`?modal=pi.chrome.me/keys`) and search for **`Vim`**.
   - Click any command to record a new key or two-step chord (e.g. `space b`), or remove a default key.
   - Any `<Space> <key>` or `Ctrl+Space <key>` chord you bind to **any** Pi Roam command automatically appears in the Which-Key popup.
2. **In `keybindings.json` (`~/.config/pi/server/default/keybindings.json`)**:
   - See [`plugins/vim/README.md`](plugins/vim/README.md#configuring-keybindings-preferences) for a complete, ready-to-copy `keybindings.json` template covering session switching, tmux/Herdr pane splits & focus, tab navigation, side-pane toggles, and Annotate shortcuts.
