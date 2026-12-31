# Vim

Modal Vim editing in the composer, transcript keyboard navigation, agent request & dialog navigation, home-row jump hints, a live Which-Key leader popup (`<Space>` / `Ctrl+Space`), global session & project switchers, side-pane toggles, and `pedroklein.annotate` integration for Pi Roam.

![The Which-Key leader popup over a session in Normal mode](images/which-key.webp)

## Features

### 1. Composer Modal Editing (`INSERT`, `NORMAL`, `VISUAL`, `V-LINE`)
- **Auto-Insert on click/focus**: clicking anywhere inside the composer box or focusing it from outside automatically enters `INSERT` mode.
- **Normal mode (`Escape`, `Ctrl+[`, or optional quick `jk` / `kj` / `jj`)**:
  - **Motions & Counts**: `h`, `j`, `k`, `l`, `w`, `b`, `e`, `0`, `^`, `$`, `gg`, `G`, plus numeric counts such as `5j`, `3w`, `2dd`, `d2w`.
  - **Insert entry**: `i`, `a`, `I`, `A`, `o`, `O`
  - **Visual selection**: `v` (characterwise), `V` (linewise), `o` (swap selection ends)
  - **Operators & edits**: `x`, `s`, `S`, `D`, `C`, `dd`, `dw`, `de`, `db`, `d$`, `d0`, `cc`, `cw`, `ce`, `cb`, `c$`, `c0`, `yy`, `yw`, `Y`, `p`, `P`, `u` (undo)
  - **Transcript, tab & request control from Composer Normal mode**: `Ctrl+d` / `Ctrl+u` scrolls the active pane half a page; `H` / `L` and `gt` / `gT` switch session tabs; `g r` jumps to the active agent request/approval; pressing `Escape` a second time in Normal mode blurs the composer so you can navigate the transcript directly.

### 2. Unified Leader & Live Which-Key Popup (`<Space>` & `Ctrl+Space`)
- Press **`<Space>`** (configurable to `,`, `\`, or `;`) in Normal mode or outside any text field, or **`Ctrl+Space`** (configurable to `Ctrl+;`, `Alt+Space`, or disabled) from anywhere (including Composer `INSERT` mode and the Terminal) to open the **Which-Key** popup.
- **Live registry sync**: Which-Key reads Pi Roam's effective keybindings (`Commands` + `KeyRules`) in real time. Any `<Leader> <key>` or `<InsertLeader> <key>` chord you add, change, or remove in **Your preferences → Keyboard shortcuts** or `keybindings.json` updates the Which-Key popup and dispatcher immediately.

### 3. Answer Agent Requests (`ask` / Approvals), Dialogs & Menus by Keyboard
- **Jump to active agent request (`g r` or `<Leader> q`)**: focuses the newest unanswered agent question or approval (`[data-transcript-entry="pi.things.request"]` or `[data-request-pane]`), and cycles through open requests if pressed again.
- **Navigate choices (`j` / `k` / `h` / `l` / `gg` / `G`)**: moves between radio options, checkboxes, switches, fields, and buttons inside an agent request or modal dialog (`[data-command-scope="overlay"]`).
- **Safe pick & submit (`Space` & `Enter`)**:
  - Landing on a request focuses its first choice or field—never a submit/approve button—so an extra `Enter` cannot accidentally approve or decline.
  - **`Space`** picks/toggles the focused option.
  - **`Enter`** on an unpicked radio choice picks it first, and submits on the next `Enter`.
- **Framed fields (`i` / `a` & `Esc`)**: stepping onto a text input frames it without trapping your `j`/`k` keys; press `i` or `a` to type inside it, and `Esc` (or `Ctrl+[` / quick `jk`) to step back out to the request/dialog.
- **Menus & Comboboxes**: `Ctrl+j` / `Ctrl+k` and `Ctrl+n` / `Ctrl+p` move down/up in command menus, comboboxes, and dialogs; plain `j`/`k`, `h`/`l`, `gg`/`G` navigate open menus.

### 4. Global Session & Project Switchers

![The session switcher, opened with Space Space](images/switcher.webp)

- **Switch session (`<Leader> <Space>`)**: searches across all sessions in the Pi, ranked with **Waiting for you** (blocked on `ask` / `needs-you`) first, **Working** second, and **Recent sessions** third.
- **Switch project, workstream or repo (`<Leader> w` or `<Leader> .`)**: fuzzy-searches all projects, workstreams, and tracked GitHub repositories across your Pi, sorted with active/waiting workstreams at the top.
- **Archive session (`<Leader> A`)**: archives the session you are in. It opens Pi Roam's Archive page for it; press `Enter` to confirm. With a sidebar row focused, it archives that row instead. Restore it from the sidebar's **Archive** fold.

### 5. Transcript, Sidebar, File Tree & Terminal Navigation
- **Scrolling & Message Jumping (`j` / `k`, `5j`, `Ctrl+d` / `Ctrl+u`, `gg` / `G`, `{` / `}`)**: scrolls whichever pane is currently focused (Chat transcript, Changes diff, Files viewer, Trail review); `{` and `}` jump to the previous/next message.
- **Sidebar (`[data-coding-sidebar]`) & File Tree (`[data-files-rows]`)**: `j` / `k` / `gg` / `G` move between rows, `h` / `l` collapse/expand folders in the file tree, and `Enter` / `o` opens the focused item. `dd` archives the focused sidebar row (a session, project or place), through the row's own menu: it only works where the row's menu offers **Archive**.
- **Terminal (`TERMINAL` mode)**: every key goes to the shell except your Insert-mode leader (`Ctrl+Space`), `Ctrl+h/j/k/l` pane focus, and **`Ctrl+\ Ctrl+n`** (`gefersonhess.vim.leave-terminal`) which leaves the terminal back to Normal mode. A floating corner badge displays the current mode whenever no composer is visible or while inside the terminal.
![Home-row jump hints on every link, chip and button](images/hints.webp)

- **Home-row Jump Hints (`f` or `<Leader> o`)**: overlays prefix-free home-row badges on visible, unobstructed links, file chips, buttons, tabs, and menu items (automatically scoped to the active modal overlay when one is open).

### 6. Side-Pane Toggles
- `<Leader> g` — Toggle **Changes (Git)** side pane (`pi.vcs.changes`)
- `<Leader> t` — Toggle **Terminal** side pane (`pi.terminals.pane`)
- `<Leader> f` — Toggle **Files** side pane (`pi.files.pane`)
- `<Leader> v` — Toggle **Trail** code review side pane (`gefersonhess.trail.pane`)
- `<Leader> m` — Toggle **Session Info** side pane (`pi.debug.session-info`)

### 7. `pedroklein.annotate` Integration
Works seamlessly with Pedro Klein's **Annotate** (`pedroklein.annotate`) plugin:
- **Toggle Pinpoint block mode (`m` or `<Leader> d`)**: blurs the composer, turns on Pinpoint mode (`[data-annotate-pinpoint]`), and frames the latest block so you can step through paragraphs, list items, and code blocks with **`j`** / **`k`**.
- **Direct note kind shortcuts (`c`, `r`, `d` / `x`, `q` / `?`)**:
  - When a block is framed in **Pinpoint mode** OR when you select text with the mouse and the **floating selection bar** (`[data-annotate-bar]`) appears, press:
    - **`c`** → **Comment**
    - **`r`** → **Replace**
    - **`d`** or **`x`** → **Remove**
    - **`q`** or **`?`** → **Question**
- **Cycle note kinds in the Note Editor (`Tab` / `Shift+Tab`)**: while typing inside the Annotate note editor (`[data-annotate-editor]`), press `Tab` or `Shift+Tab` to cycle through `Comment → Replace → Remove → Question` without losing focus in the text field (`Cmd/Ctrl+Enter` saves, `Escape` cancels).
- **Review queued notes (`<Leader> D`)**: opens the Annotate Notes review popover (`[data-annotate-notes]`).

---

## Configuring Keybindings & Preferences

All 28 Vim actions are registered as native Pi Roam `Command`s, and the Leader and Insert-escape keys are personal Pi Roam preferences, so you can customize everything visually in the UI or declaratively in `keybindings.json`.

### Change Leader & Quick-Escape Keys
1. Click your profile avatar in the bottom-left corner → **Your preferences → Preferences** (`?modal=pi.chrome.me/preferences`).
2. Under the **Vim** section:
   - **Leader key**: choose between **`Space (SPC)`** (default), **`Comma (,)`**, **`Backslash (\)`**, or **`Semicolon (;)`**.
   - **Insert-mode leader chord**: choose between **`Ctrl+Space`** (default), **`Ctrl+;`**, **`Alt+Space`**, or **`Disabled`**.
   - **Insert-mode quick escape**: choose between **`Disabled (Esc / Ctrl+[ only)`** (default), **`jk`**, **`kj`**, or **`jj`**.

### Method 1: Edit in Pi Roam's Keyboard Shortcuts UI (Recommended)
1. Press **`<Space> ?`** (or **`Ctrl+Space ?`**), or click your profile avatar in the bottom-left corner → **Your preferences → Keyboard shortcuts** (`?modal=pi.chrome.me/keys`).
2. Type **`Vim`** in the search box to see all commands under the **Vim** heading (or click the keyboard icon in the search bar to search by pressing a key).
3. Click **`+`** on any command to record a new keybinding, or click **`×`** to remove a default keybinding.
4. You can also bind `<Space> <key>` + `<Ctrl+Space> <key>` to **any** command from any other plugin—the Which-Key popup will automatically include it!

### Method 2: Edit `~/.config/pi/server/default/keybindings.json`
To share your bindings across devices or dotfiles, place this in `~/.config/pi/server/default/keybindings.json`:

```jsonc
{
	"$schema": "https://pi.dev/schemas/pi-roam-keybindings.schema.json",

	// Session, Project/Workstream/Repo, Search, Command Menu, Sidebar & Reload
	"gefersonhess.vim.switch-session": { "add": ["ctrl+space space", "space space"] },
	"gefersonhess.vim.switch-project": { "add": ["ctrl+space w", "space w", "ctrl+space .", "space ."] },
	"pi.coding.new-session": { "add": ["ctrl+space c", "space c"] },
	"pi.search.messages": { "add": ["ctrl+space /", "space /"] },
	"pi.commands.open": { "add": ["ctrl+space ;", "space ;", "ctrl+space shift+;", "space shift+;"] },
	"pi.coding.show-sidebar": { "add": ["ctrl+space e", "space e"] },
	"pi.coding.hide-sidebar": { "add": ["ctrl+space e", "space e"] },
	"pi.chrome.apply-plugins": { "add": ["ctrl+space r", "space r"] },
	"pi.sessions.archive": { "add": ["ctrl+space shift+a", "space shift+a"] },

	// Panes & Tabs (tmux / LazyVim style)
	"pi.layout.focus-left": { "add": ["ctrl+space h", "space h", "ctrl+h"], "remove": ["mod+; left"] },
	"pi.layout.focus-down": { "add": ["ctrl+space j", "space j", "ctrl+j"], "remove": ["mod+; down"] },
	"pi.layout.focus-up": { "add": ["ctrl+space k", "space k", "ctrl+k"], "remove": ["mod+; up"] },
	"pi.layout.focus-right": { "add": ["ctrl+space l", "space l", "ctrl+l"], "remove": ["mod+; right"] },
	"pi.layout.move-left": { "add": ["ctrl+space shift+h", "space shift+h"], "remove": ["mod+; shift+left"] },
	"pi.layout.move-down": { "add": ["ctrl+space shift+j", "space shift+j"], "remove": ["mod+; shift+down"] },
	"pi.layout.move-up": { "add": ["ctrl+space shift+k", "space shift+k"], "remove": ["mod+; shift+up"] },
	"pi.layout.move-right": { "add": ["ctrl+space shift+l", "space shift+l"], "remove": ["mod+; shift+right"] },
	"pi.layout.split-right": { "add": ["ctrl+space =", "space ="], "remove": ["mod+; \\"] },
	"pi.layout.split-down": { "add": ["ctrl+space -", "space -"], "remove": ["mod+; -"] },
	"pi.layout.close": { "add": ["ctrl+space x", "space x"], "remove": ["mod+; w"] },
	"pi.coding.close-side-panel": { "add": ["ctrl+space x", "space x"] },
	"pi.layout.zoom": { "add": ["ctrl+space z", "space z"], "remove": ["mod+; z"] },
	"pi.layout.previous-tab": { "add": ["ctrl+space p", "space p", "shift+left"], "remove": ["mod+; ["] },
	"pi.layout.next-tab": { "add": ["ctrl+space n", "space n", "shift+right"], "remove": ["mod+; ]"] },

	// Side-Pane Tool Toggles
	"gefersonhess.vim.toggle-changes": { "add": ["ctrl+space g", "space g"] },
	"gefersonhess.vim.toggle-terminal": { "add": ["ctrl+space t", "space t"] },
	"gefersonhess.vim.toggle-files": { "add": ["ctrl+space f", "space f"] },
	"gefersonhess.vim.toggle-trail": { "add": ["ctrl+space v", "space v"] },
	"gefersonhess.vim.toggle-info": { "add": ["ctrl+space m", "space m"] },

	// Agent, Annotate & Vim Actions
	"pi.providers.change-model": { "add": ["ctrl+space a", "space a"] },
	"pi.providers.thinking-level": { "add": ["ctrl+space shift+t", "space shift+t"] },
	"pi.transcript.compact": { "add": ["ctrl+space u", "space u"] },
	"pi.transcript.stop-run": { "add": ["ctrl+space s", "space s"] },
	"gefersonhess.vim.focus-composer": { "add": ["i", "ctrl+space i", "space i"] },
	"gefersonhess.vim.focus-request": { "add": ["g r", "ctrl+space q", "space q"] },
	"gefersonhess.vim.jump-hints": { "add": ["f", "ctrl+space o", "space o"] },
	"gefersonhess.vim.toggle-pinpoint": { "add": ["m", "ctrl+space d", "space d"] },
	"gefersonhess.vim.review-notes": { "add": ["ctrl+space shift+d", "space shift+d"] },
	"gefersonhess.vim.yank-code": { "add": ["ctrl+space y", "space y"] },
	"gefersonhess.vim.yank-answer": { "add": ["ctrl+space shift+y", "space shift+y"] },
	"gefersonhess.vim.edit-keybindings": { "add": ["ctrl+space shift+/", "space shift+/"] }
}
```

---

## Command Reference

| Command ID | Default Keys | Description |
| :--- | :--- | :--- |
| `gefersonhess.vim.switch-session` | `space space`, `ctrl+space space` | Switch session across all projects (Waiting → Working → Idle) |
| `gefersonhess.vim.switch-project` | `space w`, `space .`, `ctrl+space w` | Switch project, workstream, or repo across the Pi |
| `gefersonhess.vim.focus-composer` | `i`, `space i`, `ctrl+space i` | Focus the session composer in `INSERT` mode |
| `gefersonhess.vim.focus-request` | `g r`, `space q`, `ctrl+space q` | Focus the newest unanswered agent request or approval |
| `gefersonhess.vim.jump-hints` | `f`, `space o`, `ctrl+space o` | Show home-row jump hints on visible elements |
| `gefersonhess.vim.toggle-changes` | `space g`, `ctrl+space g` | Toggle the Git Changes side pane |
| `gefersonhess.vim.toggle-terminal` | `space t`, `ctrl+space t` | Toggle the Terminal side pane |
| `gefersonhess.vim.toggle-files` | `space f`, `ctrl+space f` | Toggle the Files side pane |
| `gefersonhess.vim.toggle-trail` | `space v`, `ctrl+space v` | Toggle the Trail review side pane |
| `gefersonhess.vim.toggle-info` | `space m`, `ctrl+space m` | Toggle the Session Info side pane |
| `gefersonhess.vim.toggle-pinpoint` | `m`, `space d`, `ctrl+space d` | Toggle Annotate Pinpoint block-selection mode |
| `gefersonhess.vim.review-notes` | `space shift+d`, `ctrl+space shift+d` | Open Annotate queued Notes review popover |
| `gefersonhess.vim.annotate-comment` | `c` | Annotate active selection or Pinpoint block as Comment |
| `gefersonhess.vim.annotate-replace` | `r` | Annotate active selection or Pinpoint block as Replace |
| `gefersonhess.vim.annotate-remove` | `d`, `x` | Annotate active selection or Pinpoint block as Remove |
| `gefersonhess.vim.annotate-question` | `q`, `shift+/` (`?`) | Annotate active selection or Pinpoint block as Question |
| `gefersonhess.vim.scroll-down` | `j` | Scroll active pane down one line |
| `gefersonhess.vim.scroll-up` | `k` | Scroll active pane up one line |
| `gefersonhess.vim.scroll-half-down` | `ctrl+d` | Scroll active pane half-page down |
| `gefersonhess.vim.scroll-half-up` | `ctrl+u` | Scroll active pane half-page up |
| `gefersonhess.vim.scroll-top` | `g g` | Scroll active pane to top |
| `gefersonhess.vim.scroll-bottom` | `shift+g` (`G`) | Scroll active pane to bottom |
| `gefersonhess.vim.prev-message` | `shift+[` (`{`) | Jump to previous message in conversation |
| `gefersonhess.vim.next-message` | `shift+]` (`}`) | Jump to next message in conversation |
| `gefersonhess.vim.leave-terminal` | `ctrl+\ ctrl+n` | Leave terminal to Normal mode on the pane |
| `gefersonhess.vim.yank-code` | `space y`, `ctrl+space y` | Copy the latest code block to the clipboard |
| `gefersonhess.vim.yank-answer` | `space shift+y`, `ctrl+space shift+y` | Copy the latest assistant answer to the clipboard |
| `gefersonhess.vim.edit-keybindings` | `space shift+/` (`?`), `ctrl+space shift+/` | Open Pi Roam's Keyboard Shortcuts UI filtered to `Vim` |
