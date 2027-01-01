// What a vimrc's ex commands do here: the editor's own actions, and Pi Roam's commands in place of Obsidian's. An
// Obsidian command with no match in Pi is named as such in the settings, never guessed at.
import type { ExAction } from "./vimrc.ts";

/** The editor's own actions, by name: what `exmap <name> editor <action>` runs. */
export const EDITOR_ACTIONS = [
	"save",
	"checkbox",
	"followLink",
	"outline",
	"find",
	"toggleSource",
	"togglePreview",
	"viewRead",
	"viewWrite",
	"viewLive",
	"viewBoth",
	"foldToggle",
	"foldAll",
	"unfoldAll",
	"timestamp",
	"date",
	"back",
	"forward",
	"zen",
	"typewriter",
	"focus",
] as const;

/** One of the editor's own actions. */
export type EditorAction = (typeof EDITOR_ACTIONS)[number];

/** What an ex command runs: an editor action, the first of Pi Roam's commands that applies where the focus is, or nothing. */
export type Resolved =
	| { readonly kind: "editor"; readonly action: EditorAction }
	| { readonly kind: "pi"; readonly commands: readonly string[] }
	| { readonly kind: "none"; readonly why: string };

/** Obsidian's commands, by id, as the editor or Pi Roam does them. */
const OBSIDIAN: Readonly<Record<string, EditorAction | readonly string[]>> = {
	"editor:toggle-checklist-status": "checkbox",
	"editor:follow-link": "followLink",
	"outline:open": "outline",
	"editor:toggle-source": "toggleSource",
	"markdown:toggle-preview": "togglePreview",
	"editor:toggle-fold": "foldToggle",
	"editor:fold-all": "foldAll",
	"editor:unfold-all": "unfoldAll",
	"editor:open-search": "find",
	"app:go-back": "back",
	"app:go-forward": "forward",
	"editor:save-file": "save",
	"templater-obsidian:templates/timestamp.md": "timestamp",
	"templater-obsidian:templates/date.md": "date",
	"command-palette:open": ["pi.commands.open"],
	"app:toggle-left-sidebar": ["pi.coding.show-sidebar", "pi.coding.hide-sidebar"],
	"file-explorer:reveal-active-file": ["pi.files.browse"],
	"switcher:open": ["pi.files.browse"],
	"workspace:close": ["pi.layout.close"],
	"workspace:previous-tab": ["pi.layout.previous-tab"],
	"workspace:next-tab": ["pi.layout.next-tab"],
	"workspace:split-vertical": ["pi.layout.split-right"],
	"workspace:split-horizontal": ["pi.layout.split-down"],
	"workspace:close-tab-group": ["pi.coding.close-side-panel", "pi.layout.close"],
	"editor:focus-left": ["pi.layout.focus-left"],
	"editor:focus-right": ["pi.layout.focus-right"],
	"editor:focus-top": ["pi.layout.focus-up"],
	"editor:focus-bottom": ["pi.layout.focus-down"],
	"pi-agent:toggle-chat": ["gefersonhess.vim.focus-composer"],
	"pi-agent:quick-prompt": ["gefersonhess.vim.focus-composer"],
};

/** What ex action `action` runs here. */
export function resolve(action: ExAction): Resolved {
	if (action.kind === "pi") return { kind: "pi", commands: [action.command] };
	if (action.kind === "editor")
		return (EDITOR_ACTIONS as readonly string[]).includes(action.action)
			? { kind: "editor", action: action.action as EditorAction }
			: { kind: "none", why: `the editor has no action \`${action.action}\`` };
	const done = OBSIDIAN[action.command];
	if (done === undefined) return { kind: "none", why: `Pi has nothing for Obsidian's \`${action.command}\` yet` };
	return typeof done === "string" ? { kind: "editor", action: done } : { kind: "pi", commands: done };
}
