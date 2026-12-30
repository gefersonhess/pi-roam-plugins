---
layout: page
title: Pi Roam plugins by gefersonhess
titleTemplate: false
---

<div class="vp-doc home">

# Pi Roam plugins

Three plugins for [Pi Roam](https://pi.dev): drive Pi by keyboard, give the conversation room, and let agents ask your
language servers. Take the ones you need: each works without the others.

**[Install](/install#installation)** from `https://github.com/gefersonhess/pi-roam-plugins` in the Plugins app, or
symlink a checkout.

<div class="plugins">
<a href="./vim"><img src="../plugins/vim/images/which-key.webp" alt=""><strong>Vim</strong><span>Modal editing in the composer, a live Which-Key leader, jump hints, session switchers and keyboard answers to agent requests.</span></a>
<a href="./workbench"><img src="../plugins/workbench/images/workbench.webp" alt=""><strong>Workbench</strong><span>A wide conversation column, full-width prompts, quiet code blocks, short file chips and a sidebar without empty places.</span></a>
<a href="./lsp"><img src="../plugins/lsp/images/diagnostics.webp" alt=""><strong>LSP</strong><span>Diagnostics, hover, definition, references and symbols from gopls, vtsls, pyright or rust-analyzer, as agent tools.</span></a>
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
- **Smart sidebar:** places without open sessions hide until you need them, with a footer toggle and a command to show
  them all; denser rows on desktop.
- **Cleaner footer:** the spend figure goes, the context and cache meters stay.

## LSP

Agents that check their code with your language servers. [Read more →](./lsp)

- **Diagnostics** for a file from every matching server, with line, column, severity and code.
- **Hover, definition, references and document symbols** at a 0-based position or for a whole file.
- **One `lsp.json`** declares the servers: globs, root markers, binary, args, settings and timeouts.
- **Per-tool switches** in the LSP tools settings page.

</div>
