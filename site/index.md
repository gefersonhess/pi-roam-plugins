---
layout: page
title: Pi Roam plugins
titleTemplate: false
---

<div class="vp-doc home">

# Pi Roam plugins

Eight plugins for [Pi Roam](https://pi.dev): drive Pi by keyboard, give the conversation room, see what every agent is
doing, find conversations by a written title, edit Markdown files, run your notes vault, let agents ask your language servers, and connect to any GitHub host. Take the ones you need: each works without the others.

**[Install](/install#installation)** with `git:github.com/gefersonhess/pi-roam-plugins` in the Plugins app (`pi-roam plugin install git:github.com/gefersonhess/pi-roam-plugins`).

<div class="plugins">
<a href="./vim"><img src="../plugins/vim/images/which-key.webp" alt=""><strong>Vim</strong><span>Modal editing in the composer, a live Which-Key leader, jump hints, session switchers and keyboard answers to agent requests.</span></a>
<a href="./workbench"><img src="../plugins/workbench/images/workbench.webp" alt=""><strong>Workbench</strong><span>A wide conversation column, full-width prompts, quiet code blocks, short file chips and a focus signal for split panes.</span></a>
<a href="./agents"><img src="../plugins/agents/images/agents.webp" alt=""><strong>Agents</strong><span>A panel at the foot of the sidebar that always shows your conversations and whether each is blocked, working, done or idle.</span></a>
<a href="./headline"><img src="../plugins/headline/images/headline.webp" alt=""><strong>Headline</strong><span>Names each conversation by what will be done in it, in a few words, and keeps it in sight above the chat.</span></a>
<a href="./markdown"><img src="../plugins/markdown/images/live.webp" alt=""><strong>Markdown</strong><span>An editor for <code>.md</code> files on a machine with a Live view as Obsidian's: saves as you type, merges outside changes, outline, links and Vim mode.</span></a>
<a href="./vault"><img src="../plugins/vault/images/dashboard.webp" alt=""><strong>Vault</strong><span>Your Markdown vault's tasks on a board and a matrix, meeting actions, tags and where they come from, and a chat per note.</span></a>
<a href="./lsp"><img src="../plugins/lsp/images/diagnostics.webp" alt=""><strong>LSP</strong><span>Diagnostics, hover, definition, references and symbols from gopls, vtsls, pyright or rust-analyzer, as agent tools.</span></a>
<a href="./github"><img src="../plugins/github/images/settings.webp" alt=""><strong>GitHub</strong><span>One connector for github.com and GitHub Enterprise hosts: tokens from Vault or your shell, rate limits in Settings.</span></a>
</div>

## Vim

Pi Roam without the mouse. [Read more →](./vim)

<div class="features">
<div>

- **Composer modes:** `NORMAL`, `INSERT`, `VISUAL` and `V-LINE`, with motions, counts (`5j`, `2dd`, `d2w`), operators,
  yank, paste and undo. Clicking the composer enters `INSERT`.
- **Which-Key leader:** `<Space>` in Normal mode or `Ctrl+Space` anywhere opens a popup of every leader chord. It reads
  your live keybindings, so anything you bind shows up.
- **Session and project switchers:** `<Space><Space>` lists sessions with the ones waiting for you first;
  `<Space>w` jumps to a project, workstream or repo.

</div>
<img src="../plugins/vim/images/switcher.webp" alt="The session switcher">
</div>

<div class="features">
<div>

- **Jump hints:** `f` puts home-row labels on every visible link, file chip, button and tab; type one to press it.
- **Agent requests by keyboard:** `g r` jumps to the newest unanswered question or approval, `j`/`k` move between
  choices, `Space` picks and `Enter` submits. Landing on a request never focuses the approve button.
- **Navigation everywhere:** `j`/`k`, `Ctrl+d`/`Ctrl+u`, `gg`/`G` and `{`/`}` scroll the transcript, diffs and files;
  `H`/`L` switch tabs; the sidebar and file tree move with `j`/`k`/`h`/`l`.
- **Side panes and Annotate:** `<Space>g`, `t`, `f`, `v`, `m` toggle Changes, Terminal, Files, Trail and Session Info;
  `m` turns on Annotate's Pinpoint and `c`/`r`/`d`/`q` pick the note kind.

</div>
<img src="../plugins/vim/images/hints.webp" alt="Jump hints">
</div>

## Workbench

More room for what agents write. [Read more →](./workbench)

- **Wide conversation column** for the transcript and composer, up to `96%` / `92rem`.
- **Full-width prompts** across the column keylines, with a left accent.
- **Quiet code fences:** top and bottom rules instead of boxed backgrounds.
- **Compact file chips:** long inline paths shorten to their file name; the full path stays in the tooltip and opens on click.
- **Multi-pane focus signal:** when multiple pane groups are open, highlights the focused group's border, split divider and tab bar rule.
- **Cleaner footer:** the spend figure goes, the context and cache meters stay.

## Agents

See which conversation needs you. [Read more →](./agents)

<div class="features">
<div>

- **Always in view:** the panel stays at the foot of the sidebar while your projects scroll above it. Collapse the
  sidebar and the status marks stay.
- **Five statuses:** blocked, failed, done, working and idle, for conversations in every project.
- **Two orders:** by project, or by priority with the blocked ones first.

</div>
<img src="../plugins/agents/images/priority.webp" alt="The agents panel ordered by priority">
</div>

## Headline

See what each conversation will get done. [Read more →](./headline)

<div class="features">
<div>

- **Named by the task:** “hey, can you look at why the c…” becomes “Fix double charge at checkout”.
- **Always in view:** the title stays above the chat, also while the sidebar is open.
- **Your names stay:** a name you or an agent chose is never replaced.

</div>
<img src="../plugins/headline/images/headline.webp" alt="A conversation with a written title in the sidebar and above the chat">
</div>

## Markdown

Edit the Markdown files on your machine in Pi. [Read more →](./markdown)

- **The file is the text:** saves about a second after you stop typing, and merges changes made elsewhere by lines,
  so Neovim, Obsidian, git and agents keep working on the same files.
- **Live, Write, Both and Read:** Live edits the note as it reads (Obsidian's Live Preview: marks hidden, tables and
  diagrams drawn, the cursor's line as written); or the source, the preview beside it, or the preview alone.
- **Typing help:** `/` inserts tables, lists and diagrams; toolbars for selections and tables; properties from the
  frontmatter; outline, find and replace, folds.
- **Links:** `[[` picks a note, or a Pi session, place or thing; `gd` follows the link under the cursor.
- **Vim mode** with a vimrc, and optional offline prose checks.

## Vault

Run your notes vault from Pi. [Read more →](./vault)

<div class="features">
<div>

- **Tasks:** a board by TaskNotes status with a triage column, and a matrix by priority and due date.
- **Meeting actions:** every open `- [ ]` of your meeting notes, ticked in place.
- **Tags:** where each tag comes from, `tags` or migrated `org_tags`.
- **A chat per note:** its own session, the note open beside it.
- **Templates:** task, meeting, note, interview and journal, never overwriting a file without asking.

</div>
<img src="../plugins/vault/images/chat.webp" alt="A note's chat with the note open beside it in the Markdown editor">
</div>

## LSP

Agents that check their code with your language servers. [Read more →](./lsp)

- **Diagnostics** for a file from every matching server, with line, column, severity and code.
- **Hover, definition, references and document symbols** at a 0-based position or for a whole file.
- **One `lsp.json`** declares the servers: globs, root markers, binary, args, settings and timeouts.
- **Per-tool switches** in the LSP tools settings page.

## GitHub

One GitHub connection for every plugin that needs one. [Read more →](./github)

- **Any host:** `github.com` and GitHub Enterprise hosts, each with its own profile, overridable per place.
- **Tokens stay on the server:** from a PAT sealed in Pi's Vault, or a variable exported in your login shell.
- **Rate limits** and a connection test per host in Settings.
- **For other plugins:** a server-side client with retries on transient errors.

</div>
