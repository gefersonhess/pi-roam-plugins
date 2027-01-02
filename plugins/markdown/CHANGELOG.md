## Unreleased

### Fixed

- A date property's picker follows Pi's light or dark theme instead of the system's.

### Added

- Local leader, in Your settings → Preferences → Markdown editor: the key that starts a note's own commands (Space, comma, backslash or semicolon). Until you pick one, it is the vimrc's `mapleader`, else Space.
- Paragraphs and list items in the preview are justified. Your settings → Preferences → Markdown editor → Justify text turns it off.
- A Markdown file opens in the editor, in Read (presented; `i` or Esc for Write), instead of Pi Roam's rendered view, which stays a choice in the File pane's viewers menu. A file moved back to Rendered stays there.
- The properties table in the text edits its values in place: status and priority as a choice, lists as chips, true or false as a checkbox, dates, words. Only the edited value's YAML changes.

### Fixed

- A vimrc's `mapleader` other than Space starts the note's commands in Read too, and comma or semicolon as the leader works in Vim's Normal mode.

## [0.1.0]

### Added

- First version.
