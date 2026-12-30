# LSP

![An agent checks a Go file with gopls diagnostics](images/diagnostics.webp)

Gives agents the language servers you already use (`gopls`, `vtsls`, `pyright`, `rust-analyzer`, …), so they can check
code for errors, read types and follow symbols instead of guessing from text.

## Features

- **Diagnostics after an edit:** an agent opens or refreshes a file in every matching language server and gets back its
  current errors and warnings, with line, column, severity and code.
- **Types and docs on hover:** the type and documentation of the symbol at a position.
- **Go to definition and find references:** where a symbol is defined and every place that uses it.
- **Document symbols:** the outline of a file (functions, types, methods) in one call.
- **One declarative config:** servers come from `lsp.json` (`~/.local/share/pi/work/agent/lsp.json` or
  `~/.pi/agent/lsp.json`): file globs, root markers, binary, args, settings and timeouts per server.
- **Per-tool switches:** turn each tool on or off for a place in the **LSP tools** settings page.

## Tools (`gefersonhess__lsp__tools__*`)

- `diagnostics({ path })`: opens or refreshes `path` in every matching language server and returns current diagnostics.
- `hover({ path, line, character })`: returns hover type and documentation at a 0-based line and character offset.
- `definition({ path, line, character })`: returns definition locations for the symbol at a 0-based position.
- `references({ path, line, character, includeDeclaration? })`: returns reference locations for the symbol at a 0-based position.
- `symbols({ path })`: returns document symbols for `path`.
