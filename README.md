# pi-roam-plugins

Portable Pi Roam plugins by `@gefersonhess`. See what each one does, with pictures, at
**[gefersonhess.github.io/pi-roam-plugins](https://gefersonhess.github.io/pi-roam-plugins/)**.

![Workbench layout in Pi Roam](plugins/workbench/images/workbench.webp)

## Plugins

| Plugin | Folder | Description |
| :--- | :--- | :--- |
| **`gefersonhess.vim`** | [`plugins/vim`](plugins/vim/README.md) | Modal Vim editing in the composer, transcript navigation (`j/k`, `Ctrl+u/d`, `gg/G`, `H/L`), home-row jump hints (`f`), a live Which-Key leader popup (`<Space>` / `Ctrl+Space`), global session & project switchers, side-pane toggles, and `pedroklein.annotate` integration. |
| **`gefersonhess.workbench`** | [`plugins/workbench`](plugins/workbench/README.md) | Wide conversation column, full-width left-accented user prompts, quiet code fences, compact inline file links, and smart sidebar filtering with single-child place chain flattening. |
| **`gefersonhess.lsp`** | [`plugins/lsp`](plugins/lsp/README.md) | Language server diagnostics, hover, definition, references, and document symbols backed by `lsp.json` (`gopls`, `vtsls`, `pyright`, `rust-analyzer`). |
| **`gefersonhess.markdown`** | [`plugins/markdown`](plugins/markdown/README.md) | A Markdown editor for `.md` files on a machine: saves as you type, watches and merges outside changes, Write/Both/Read with a preview, properties, outline, find, `[[` links to notes and Pi sessions, Vim mode with a vimrc, and Jira blocks. |
| **`gefersonhess.github`** | [`plugins/github`](plugins/github/README.md) | One GitHub connector for `github.com` and Enterprise hosts: tokens from Vault or a login-shell variable, kept server-side, with rate limits and a connection test in Settings. |

---

## Installation

You can install these plugins directly from GitHub in Pi Roam or from a local checkout.

### Option 1: Install from the Pi Roam Plugins UI
1. Open the **Plugins** app in Pi Roam (click the Plugins icon in the top bar or run `Cmd+K` → **Plugins**).
2. Click **Add plugin** and enter:
   ```text
   https://github.com/gefersonhess/pi-roam-plugins
   ```
3. Enable the plugins you want (`Vim`, `Workbench`, `LSP`, `Markdown`, `GitHub`) and click **Apply**.

### Option 2: Install from a Local Checkout (Symlink)
Clone the repository and symlink the plugin folders into your Pi Roam server's `plugins/` directory (`~/.config/pi/server/default/plugins/`):

```sh
git clone https://github.com/gefersonhess/pi-roam-plugins.git ~/Documents/github/pi-roam-plugins
mkdir -p ~/.config/pi/server/default/plugins

ln -sfn ~/Documents/github/pi-roam-plugins/plugins/vim ~/.config/pi/server/default/plugins/vim
ln -sfn ~/Documents/github/pi-roam-plugins/plugins/workbench ~/.config/pi/server/default/plugins/workbench
ln -sfn ~/Documents/github/pi-roam-plugins/plugins/lsp ~/.config/pi/server/default/plugins/lsp
ln -sfn ~/Documents/github/pi-roam-plugins/plugins/markdown ~/.config/pi/server/default/plugins/markdown
ln -sfn ~/Documents/github/pi-roam-plugins/plugins/github ~/.config/pi/server/default/plugins/github

pi-roam apply
```

---

## Configuring Keybindings (`gefersonhess.vim`)

Every command and motion registered by `gefersonhess.vim` is a native Pi Roam `Command`, and the Which-Key popup (`<Space>` / `Ctrl+Space`) automatically reflects your live effective keybindings:

1. **In the UI (No JSON required)**:
   - Press **`<Space> ?`** (or **`Ctrl+Space ?`**) from anywhere, or open **Your preferences → Keyboard shortcuts** (`?modal=pi.chrome.me/keys`) and search for **`Vim`**.
   - Click any command to record a new key or two-step chord (e.g. `space b`), or remove a default key.
   - Any `<Space> <key>` or `Ctrl+Space <key>` chord you bind to **any** Pi Roam command automatically appears in the Which-Key popup.
2. **In `keybindings.json` (`~/.config/pi/server/default/keybindings.json`)**:
   - See [`plugins/vim/README.md`](plugins/vim/README.md#configuring-keybindings-preferences) for a complete, ready-to-copy `keybindings.json` template covering session switching, tmux/Herdr pane splits & focus, tab navigation, side-pane toggles, and Annotate shortcuts.
