# Markdown

![A note in Live beside a session: big headings, bold, a wikilink's alias, a tag, a drawn table and checkboxes](images/live.webp)

`gefersonhess.markdown`: a Markdown editor for Pi Roam. It opens `.md` files from a machine in the File pane, saves
them as you type, and keeps the text exactly as written, so Neovim, Obsidian, git and agents keep working on the same
files.

## Live

Live is the editor with the note drawn as it reads, as Obsidian's Live Preview. Move with the arrow keys or Vim's
motions: the line the cursor is on shows its Markdown as written, and a table, diagram or picture shows as written
while the cursor is in it, so you edit it as text. `j` or `k` onto a table stops on it. A picture (`![](a.png)`,
`![[a.png]]`) is found as Obsidian finds it: beside the note, from the vault's root, else anywhere in the vault.

![The cursor in the table: its Markdown shows as written, with the table toolbar; the rest stays drawn](images/live-revealed.webp)

![A callout, a rule, a mermaid diagram and a link, drawn in Live](images/live-blocks.webp)

## What it does

- **The file is the text.** Saves about a second after you stop typing (through a file beside it, renamed onto it).
  The server watches the file: a change made elsewhere shows at once, and one made while you type is merged by lines.
- **Write, Live, Both and Read.** The Markdown as written, the note as it reads and edited in place (Live, as
  Obsidian's Live Preview), the preview beside the Markdown, or the preview alone. In Live the marks hide, headings
  are big, links are links, and tables, diagrams, formulas, pictures and Jira blocks are drawn; where the cursor is,
  the line (or the block) shows as written. Every key and Vim motion works as in Write, and the file's text never
  changes by being drawn. The preview draws formulas, diagrams, GitHub's HTML tags (`<details>`) and
  ```` ```jira ```` blocks as Jira shows them, with Copy for Jira. A note opens in Live (Your settings: **Open notes
  in**); in Read `i` goes back to the text, and Esc (without Vim mode) goes to Read.
- **The note's local leader, Space by default.** In Read, and in Vim's Normal mode: `Space v l` Live, `Space v r` Read, `Space v w`
  Write, `Space v b` Both, `Space c p` Live ↔ Write, `Space c P` Read ↔ Live (as Obsidian's toggle source and toggle
  preview), `Space o` the outline, `Space z` zen mode. While you type
  after Space, the next keys and what they do show at the foot of the note. Your vimrc's `<Space>` maps that run an
  ex command (`nmap <Space>nt :note_checkbox<CR>`) join them, and win over these for the same keys. **Local
  leader** in Your settings picks another key: comma, backslash or semicolon (in Vim mode that key's own motion goes
  while it is the leader). Until you pick one, `let mapleader` in the vimrc names it. Where Space types (Write without Vim), use Esc first. Pi's own leader, Ctrl+Space (the Vim
  plugin's), works everywhere, inside the note too.
- **Typing help** (from Marginalia): `/` on an empty line inserts tables, lists, diagrams and more; toolbars for
  selected words and tables; Tab between cells; Cmd+B, I, K.
- **Frontmatter as properties**, a table in the text and above the preview; the YAML shows while the cursor is in it. In the text the values edit in place (a choice for status and priority, chips for lists, a checkbox, a date, words), each edit changing only that value's YAML; press a key to edit the YAML.
- **Outline** (moves sections), **find and replace** (Cmd+F), **fold on open**, folds shared with the preview.
- **Links.** `[[` picks a note of the vault, or a session, place or thing of Pi (`/at/w/<id>`, no host). `gd` follows
  the link under the cursor: notes as Obsidian finds them, Pi links here, web addresses in a new tab.
- **Prose checks** (off by default), as Word-Smith's: filler words, passive voice, words said twice and clichés get
  a wavy underline in the text, offline. Code, links' addresses and the frontmatter are left alone.
- **Vim mode** (`@replit/codemirror-vim`) with a vimrc in Your settings → Vim settings, read as Obsidian's Vimrc
  Support reads one: `let mapleader`, `set number`, `relativenumber`, `cursorline`, `scrolloff`, `clipboard`, the map
  commands, `unmap`, and `exmap <name> obcommand|editor|pi <id>`. Obsidian commands run Pi Roam's where it has one.
- Works with `gefersonhess.vim`: the editor keeps its keys (`data-keys-own`) and its own local leader; Ctrl+Space, the
  Vim plugin's leader, works everywhere.

## Settings

Your settings → Preferences → Markdown editor: **Open notes in** (Live, Read or Write), **Vim mode**, **Local leader**, **Fold on open**,
**Justify text** (paragraphs and lists in the preview line up at both edges; on by default), **Prose checks**.
Your settings → **Vim settings**: the vimrc.

## Develop

```sh
npm install --ignore-scripts
npm run format
npm run check
npm test
```
