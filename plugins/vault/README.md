# Vault

![The Vault app: a folder of notes, its tasks on a board by status, a triage column first](images/dashboard.webp)

Your Obsidian-style Markdown vault in Pi: its tasks on a board and a matrix, the open action items of its meetings, its
notes and tags, and a chat per note. It reads and writes the Markdown files themselves, so Obsidian, Neovim and agents
keep working on the same vault.

## Set it up

Open **Your settings → Preferences → Vault**:

- **Vault folder:** a full path, or one starting with `~/` (default `~/notes`).
- **Vault machine:** the machine the vault is on, by its name. Leave it empty for This device.

You need Use on that machine. Then open the app from Home (the Vault tile) or ⌘K → **Open Vault**.

## What it shows

- **Tasks:** one note per task in `tasks/` (or any note with `type: task`), in
  [TaskNotes](https://github.com/callumalpass/tasknotes) format. A column per status from TaskNotes' settings
  (`.obsidian/plugins/tasknotes/data.json`), in their order. A task with no status or an unknown one (`draft`) goes to
  **Triage** first. Change a task's status or priority on its card: only that frontmatter field changes.
- **Matrix:** open tasks in four groups. Important is priority high or medium. Soon is due or scheduled within a week.
- **Actions:** the unchecked `- [ ]` lines of meeting notes (`meetings/` or `type: meeting`), by meeting, newest
  first. Ticking one ticks that line in the note.
- **Notes:** every note, searchable by title, path and tag, and by folder.
- **Tags:** each tag with its count. Pick one to see its notes, whether the tag comes from `tags` or `org_tags`, and
  the `org_sections` it was migrated from.
- **Chats:** the notes that have a chat.

![The matrix: Do now, Schedule, Soon and Later](images/matrix.webp)

![Open action items of a meeting note, each with a checkbox](images/actions.webp)

![The tag explorer: #garden, with where each note's tag comes from](images/tags.webp)

**New…** makes a note from one of five templates: task (`tasks/<slug>.md`), meeting (`meetings/<date>-<slug>.md`),
note (`notes/<slug>.md`), interview (`interviews/<date>-<slug>.md`) and journal (`journal/<year>/<month>/<date>.md`).
A file that exists already is never overwritten without asking. A journal entry goes into that day's file as a new
`## HH:mm` section.

## Keys

The dashboard takes its keys like a TUI, with a cursor on the card or row you're on:

| Keys | What they do |
| :--- | :--- |
| `j` `k` (↓ ↑) | Down and up a column or list |
| `h` `l` (← →) | The column beside: board columns, matrix groups, tags and their notes |
| `gg` `G`, `Ctrl+d` `Ctrl+u` | First and last, half a page |
| `Enter` or `o` | Open the note (on a tag: its notes) |
| `x` | Tick the action item |
| `1`–`6`, `[` `]` | Tabs |
| `/` | Search notes (`Esc` or `Enter` back to the list) |
| `Ctrl+h` `Ctrl+l` | The pane beside, as with the Vim plugin |

**Space** is the dashboard's local leader; **Local leader** in Your settings → Preferences → Vault picks comma,
backslash or semicolon instead. It is the dashboard's alone: the Markdown editor has its own. While it waits, the foot of the dashboard shows the next keys: `n` new note,
`j` journal entry, `r` refresh, `c` chat about the note under the cursor, `s`/`S` and `p`/`P` the task's next or
previous status and priority, `d` show or hide done tasks, `/` search, `t` then `t m a n g c` for the tabs.
Pi's own leader, Ctrl+Space (the Vim plugin's), works here too.

![The Space leader's next keys at the foot of the dashboard, the cursor on a task](images/keys.webp)

## Reading a note

Pressing a note in the app opens it in a tab beside the dashboard, in the Markdown plugin's editor, in Read. The note
takes the focus, so the editor's keys work at once: `j`/`k` scroll, `i` goes to the text, and with Vim mode on
(Your settings → Preferences → Markdown editor → Vim mode) the text takes Vim's keys. It saves as you type.

The dashboard and the notes are panes: drag a tab to split them, and move the focus between them with ⌘; and an arrow
(or `Ctrl+h`/`Ctrl+l` with the Vim plugin). The last note pressed replaces the one before until you double-click its
tab to keep it.

![A note open beside the dashboard in the Markdown editor, in Read](images/preview.webp)

## A chat per note

**Chat** on a note opens its own session: working in the vault's folder, with the note open beside the chat in the
File pane. A note gets a session only when you start one, and keeps that one.

![A note's chat: the session on the left, the note in the Markdown editor on the right](images/chat.webp)

The index of chats is `.obsidian/pi-roam-sessions.json` in the vault. Chats from the pi-obsidian plugin
(`.obsidian/plugins/pi-agent/data.json`) show under **Chats**; starting one makes a Pi session for it.

## In a session

The **Vault** pane is in a session's **+** menu. Pressing a note there opens it in the File pane beside the chat.

![The Vault pane beside a session's chat](images/pane.webp)

## What it leaves out

The scan skips hidden folders and these top-level folders: `own`, `templates`, `archive`, `source-context`, `wiki`,
`dashboards`, `assets`, `Excalidraw`. Notes tagged `own` are left out too. Notes over 1 MB are skipped.

## Limits

- The board shows at most 5,000 notes.
- A change made outside Pi shows within a second or two, while the app or pane is open. **Refresh** reads the vault
  again.
- Without the Markdown plugin (`gefersonhess.markdown`), a note pressed in the app shows as plain text.
