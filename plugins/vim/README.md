# Vim

Modal Vim editing in the composer, transcript keyboard navigation, home-row jump hints, a Which-Key leader popup, and side-pane toggle commands for Pi Roam.

## What it adds

- **Composer Vim mode** (`NORMAL`, `INSERT`, `VISUAL`): press `Escape` inside the composer to enter Normal mode with `h/j/k/l`, `w/b/e`, `0/^/$`, `gg/G`, `i/a/I/A/o/O`, `v/V`, `x/dd/dw/cw/cc/D/C`, `yy/p`, `u`, and `Ctrl+u`/`Ctrl+d` transcript scrolling.
- **Unified Leader & Which-Key popup**: press `<Space>` in Normal mode or `Ctrl+Space` in Insert mode to open a bottom-right Which-Key guide showing active second-step chords.
- **Side-pane toggles**:
  - `gefersonhess.vim.toggle-changes` (`<Leader>g`): open or close the Git Changes pane.
  - `gefersonhess.vim.toggle-terminal` (`<Leader>t`): open or close the Terminal pane.
  - `gefersonhess.vim.toggle-files` (`<Leader>f`): open or close the Files pane.
  - `gefersonhess.vim.toggle-trail` (`<Leader>v`): open or close the Trail review pane.
  - `gefersonhess.vim.toggle-info` (`<Leader>m`): open or close the Session Info pane.
- **Transcript navigation & Jump Hints**:
  - `gefersonhess.vim.focus-composer` (`i` / `<Leader>i`): jump straight into the composer in Insert mode.
  - `gefersonhess.vim.jump-hints` (`f` / `<Leader>j`): display home-row hint badges on file chips, links, tool runs, and tabs.
  - `gefersonhess.vim.yank-code` (`<Leader>y`) and `gefersonhess.vim.yank-answer` (`<Leader>Y`): copy the focused or latest code block or full answer to the clipboard.
