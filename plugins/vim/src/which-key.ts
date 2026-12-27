export interface WhichKeyEntry {
	readonly key: string;
	readonly displayKey: string;
	readonly label: string;
	readonly commandId: string;
	readonly group: "session" | "panes" | "tools" | "agent";
	readonly args?: unknown;
}

export interface WhichKeySection {
	readonly group: WhichKeyEntry["group"];
	readonly title: string;
	readonly entries: readonly WhichKeyEntry[];
}

const GROUP_TITLES: Readonly<Record<WhichKeyEntry["group"], string>> = {
	session: "Session, Project & Search",
	tools: "Side Panes",
	panes: "Panes & Tabs",
	agent: "Agent & Vim",
};

const GROUP_ORDER: readonly WhichKeyEntry["group"][] = ["session", "tools", "panes", "agent"];

/**
 * Canonical Leader chord definitions for `<Space>` (Normal mode) and `Ctrl+Space` (Insert mode).
 * Used both to render the Which-Key popup and to dispatch second-step keys when `<Space>` is pressed in Composer Normal mode.
 */
export const DEFAULT_LEADER_ENTRIES: readonly WhichKeyEntry[] = [
	// Session, Project & Search
	{ key: "space", displayKey: "SPC", label: "Switch session…", commandId: "gefersonhess.vim.switch-session", group: "session" },
	{ key: "w", displayKey: "w / .", label: "Project / workstream / repo…", commandId: "gefersonhess.vim.switch-project", group: "session" },
	{ key: "c", displayKey: "c", label: "New session", commandId: "pi.coding.new-session", group: "session" },
	{ key: "/", displayKey: "/", label: "Search messages…", commandId: "pi.search.messages", group: "session" },
	{ key: ";", displayKey: "; / :", label: "Command menu", commandId: "pi.commands.open", group: "session" },
	{ key: "e", displayKey: "e", label: "Toggle sidebar", commandId: "pi.coding.show-sidebar", group: "session" },
	{ key: "r", displayKey: "r", label: "Apply plugins", commandId: "pi.chrome.apply-plugins", group: "session" },

	// Side Panes (formerly Herdr popups)
	{ key: "g", displayKey: "g", label: "Changes (Git)", commandId: "gefersonhess.vim.toggle-changes", group: "tools" },
	{ key: "t", displayKey: "t", label: "Terminal", commandId: "gefersonhess.vim.toggle-terminal", group: "tools" },
	{ key: "f", displayKey: "f", label: "Files", commandId: "gefersonhess.vim.toggle-files", group: "tools" },
	{ key: "v", displayKey: "v", label: "Trail review", commandId: "gefersonhess.vim.toggle-trail", group: "tools" },
	{ key: "m", displayKey: "m", label: "Session Info", commandId: "gefersonhess.vim.toggle-info", group: "tools" },

	// Panes & Tabs (Herdr / tmux)
	{ key: "h", displayKey: "h", label: "Focus left", commandId: "pi.layout.focus-left", group: "panes" },
	{ key: "j", displayKey: "j", label: "Focus down", commandId: "pi.layout.focus-down", group: "panes" },
	{ key: "k", displayKey: "k", label: "Focus up", commandId: "pi.layout.focus-up", group: "panes" },
	{ key: "l", displayKey: "l", label: "Focus right", commandId: "pi.layout.focus-right", group: "panes" },
	{ key: "=", displayKey: "=", label: "Split right", commandId: "pi.layout.split-right", group: "panes" },
	{ key: "-", displayKey: "-", label: "Split down", commandId: "pi.layout.split-down", group: "panes" },
	{ key: "x", displayKey: "x", label: "Close pane", commandId: "pi.coding.close-side-panel", group: "panes" },
	{ key: "z", displayKey: "z", label: "Zoom pane", commandId: "pi.layout.zoom", group: "panes" },
	{ key: "p", displayKey: "p", label: "Previous tab", commandId: "pi.layout.previous-tab", group: "panes" },
	{ key: "n", displayKey: "n", label: "Next tab", commandId: "pi.layout.next-tab", group: "panes" },

	// Agent & Vim
	{ key: "a", displayKey: "a", label: "Change model…", commandId: "pi.providers.change-model", group: "agent" },
	{ key: "shift+t", displayKey: "T", label: "Thinking level…", commandId: "pi.providers.thinking-level", group: "agent" },
	{ key: "u", displayKey: "u", label: "Compact context…", commandId: "pi.transcript.compact", group: "agent" },
	{ key: "s", displayKey: "s", label: "Stop agent run", commandId: "pi.transcript.stop-run", group: "agent" },
	{ key: "i", displayKey: "i", label: "Focus composer", commandId: "gefersonhess.vim.focus-composer", group: "agent" },
	{ key: "o", displayKey: "o", label: "Jump hints", commandId: "gefersonhess.vim.jump-hints", group: "agent" },
	{ key: "d", displayKey: "d (m)", label: "Annotate Pinpoint", commandId: "gefersonhess.vim.toggle-pinpoint", group: "agent" },
	{ key: "shift+d", displayKey: "D", label: "Review notes", commandId: "gefersonhess.vim.review-notes", group: "agent" },
	{ key: "y", displayKey: "y", label: "Yank code block", commandId: "gefersonhess.vim.yank-code", group: "agent" },
	{ key: "shift+y", displayKey: "Y", label: "Yank answer", commandId: "gefersonhess.vim.yank-answer", group: "agent" },
];

const HIDDEN_LEADER_ENTRIES: readonly WhichKeyEntry[] = [
	{ key: ".", displayKey: ".", label: "Project / workstream / repo…", commandId: "gefersonhess.vim.switch-project", group: "session" },
	{ key: "shift+h", displayKey: "H", label: "Move pane left", commandId: "pi.layout.move-left", group: "panes" },
	{ key: "shift+j", displayKey: "J", label: "Move pane down", commandId: "pi.layout.move-down", group: "panes" },
	{ key: "shift+k", displayKey: "K", label: "Move pane up", commandId: "pi.layout.move-up", group: "panes" },
	{ key: "shift+l", displayKey: "L", label: "Move pane right", commandId: "pi.layout.move-right", group: "panes" },
	...Array.from({ length: 9 }, (_, i) => ({
		key: String(i + 1),
		displayKey: String(i + 1),
		label: `Go to tab ${i + 1}`,
		commandId: "pi.layout.tab",
		group: "panes" as const,
		args: i + 1,
	})),
];

export function resolveLeaderEntry(secondKey: string): WhichKeyEntry | undefined {
	return (
		DEFAULT_LEADER_ENTRIES.find((item) => item.key === secondKey) ??
		HIDDEN_LEADER_ENTRIES.find((item) => item.key === secondKey)
	);
}

export function groupWhichKeyEntries(
	entries: readonly WhichKeyEntry[] = DEFAULT_LEADER_ENTRIES,
): readonly WhichKeySection[] {
	return GROUP_ORDER.map((group) => ({
		group,
		title: GROUP_TITLES[group],
		entries: entries.filter((entry) => entry.group === group),
	})).filter((section) => section.entries.length > 0);
}

/**
 * Matches a `KeyboardEvent`-like input to a second-step key name in `DEFAULT_LEADER_ENTRIES`.
 */
export function normalizeLeaderSecondKey(event: {
	readonly key: string;
	readonly shiftKey?: boolean;
	readonly ctrlKey?: boolean;
	readonly altKey?: boolean;
	readonly metaKey?: boolean;
}): string | undefined {
	if (event.ctrlKey || event.altKey || event.metaKey) return undefined;
	if (event.key === " ") return "space";
	if (event.key === ":") return ";";
	if (event.key.length === 1) {
		const lower = event.key.toLowerCase();
		if (event.shiftKey && /^[a-z]$/.test(lower)) {
			return `shift+${lower}`;
		}
		return lower;
	}
	return undefined;
}
