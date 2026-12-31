import type { KeyStep, KeySteps } from "@earendil-works/pi-roam/v1";
import {
	type InsertLeaderKeyValue,
	type LeaderKeyValue,
	leaderDisplayLabel,
} from "./preferences.ts";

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

export interface LiveBoundKey {
	readonly command: string;
	readonly text: string;
	readonly steps: KeySteps;
	readonly args: unknown;
}

const GROUP_TITLES: Readonly<Record<WhichKeyEntry["group"], string>> = {
	session: "Session, Project & Search",
	tools: "Side Panes",
	panes: "Panes & Tabs",
	agent: "Agent & Vim",
};

const GROUP_ORDER: readonly WhichKeyEntry["group"][] = [
	"session",
	"tools",
	"panes",
	"agent",
];

/**
 * Canonical Leader chord definitions for `<Space>` (Normal mode) and `Ctrl+Space` (Insert mode).
 * Used as the baseline ordering and default labels, while live bindings from Pi Roam's `Commands` + `KeyRules`
 * registry override or extend these entries dynamically whenever a person edits their shortcuts in Pi Roam.
 */
export const DEFAULT_LEADER_ENTRIES: readonly WhichKeyEntry[] = [
	// Session, Project & Search
	{
		key: "space",
		displayKey: "SPC",
		label: "Switch session…",
		commandId: "gefersonhess.vim.switch-session",
		group: "session",
	},
	{
		key: "w",
		displayKey: "w / .",
		label: "Project / workstream / repo…",
		commandId: "gefersonhess.vim.switch-project",
		group: "session",
	},
	{
		key: "c",
		displayKey: "c",
		label: "New session",
		commandId: "pi.coding.new-session",
		group: "session",
	},
	{
		key: "/",
		displayKey: "/",
		label: "Search messages…",
		commandId: "pi.search.messages",
		group: "session",
	},
	{
		key: ";",
		displayKey: "; / :",
		label: "Command menu",
		commandId: "pi.commands.open",
		group: "session",
	},
	{
		key: "e",
		displayKey: "e",
		label: "Toggle sidebar",
		commandId: "pi.coding.show-sidebar",
		group: "session",
	},
	{
		key: "shift+a",
		displayKey: "A",
		label: "Archive session",
		commandId: "pi.sessions.archive",
		group: "session",
	},
	{
		key: "r",
		displayKey: "r",
		label: "Apply plugins",
		commandId: "pi.chrome.apply-plugins",
		group: "session",
	},

	// Side Panes (formerly Herdr popups)
	{
		key: "g",
		displayKey: "g",
		label: "Changes (Git)",
		commandId: "gefersonhess.vim.toggle-changes",
		group: "tools",
	},
	{
		key: "t",
		displayKey: "t",
		label: "Terminal",
		commandId: "gefersonhess.vim.toggle-terminal",
		group: "tools",
	},
	{
		key: "f",
		displayKey: "f",
		label: "Files",
		commandId: "gefersonhess.vim.toggle-files",
		group: "tools",
	},
	{
		key: "v",
		displayKey: "v",
		label: "Trail review",
		commandId: "gefersonhess.vim.toggle-trail",
		group: "tools",
	},
	{
		key: "m",
		displayKey: "m",
		label: "Session Info",
		commandId: "gefersonhess.vim.toggle-info",
		group: "tools",
	},

	// Panes & Tabs (Herdr / tmux)
	{
		key: "h",
		displayKey: "h",
		label: "Focus left",
		commandId: "pi.layout.focus-left",
		group: "panes",
	},
	{
		key: "j",
		displayKey: "j",
		label: "Focus down",
		commandId: "pi.layout.focus-down",
		group: "panes",
	},
	{
		key: "k",
		displayKey: "k",
		label: "Focus up",
		commandId: "pi.layout.focus-up",
		group: "panes",
	},
	{
		key: "l",
		displayKey: "l",
		label: "Focus right",
		commandId: "pi.layout.focus-right",
		group: "panes",
	},
	{
		key: "=",
		displayKey: "=",
		label: "Split right",
		commandId: "pi.layout.split-right",
		group: "panes",
	},
	{
		key: "-",
		displayKey: "-",
		label: "Split down",
		commandId: "pi.layout.split-down",
		group: "panes",
	},
	{
		key: "x",
		displayKey: "x",
		label: "Close pane",
		commandId: "pi.coding.close-side-panel",
		group: "panes",
	},
	{
		key: "z",
		displayKey: "z",
		label: "Zoom pane",
		commandId: "pi.layout.zoom",
		group: "panes",
	},
	{
		key: "p",
		displayKey: "p",
		label: "Previous tab",
		commandId: "pi.layout.previous-tab",
		group: "panes",
	},
	{
		key: "n",
		displayKey: "n",
		label: "Next tab",
		commandId: "pi.layout.next-tab",
		group: "panes",
	},

	// Agent & Vim
	{
		key: "a",
		displayKey: "a",
		label: "Change model…",
		commandId: "pi.providers.change-model",
		group: "agent",
	},
	{
		key: "shift+t",
		displayKey: "T",
		label: "Thinking level…",
		commandId: "pi.providers.thinking-level",
		group: "agent",
	},
	{
		key: "u",
		displayKey: "u",
		label: "Compact context…",
		commandId: "pi.transcript.compact",
		group: "agent",
	},
	{
		key: "s",
		displayKey: "s",
		label: "Stop agent run",
		commandId: "pi.transcript.stop-run",
		group: "agent",
	},
	{
		key: "i",
		displayKey: "i",
		label: "Focus composer",
		commandId: "gefersonhess.vim.focus-composer",
		group: "agent",
	},
	{
		key: "q",
		displayKey: "q (gr)",
		label: "Focus agent request",
		commandId: "gefersonhess.vim.focus-request",
		group: "agent",
	},
	{
		key: "o",
		displayKey: "o",
		label: "Jump hints",
		commandId: "gefersonhess.vim.jump-hints",
		group: "agent",
	},
	{
		key: "d",
		displayKey: "d (m)",
		label: "Annotate Pinpoint",
		commandId: "gefersonhess.vim.toggle-pinpoint",
		group: "agent",
	},
	{
		key: "shift+d",
		displayKey: "D",
		label: "Review notes",
		commandId: "gefersonhess.vim.review-notes",
		group: "agent",
	},
	{
		key: "y",
		displayKey: "y",
		label: "Yank code block",
		commandId: "gefersonhess.vim.yank-code",
		group: "agent",
	},
	{
		key: "shift+y",
		displayKey: "Y",
		label: "Yank answer",
		commandId: "gefersonhess.vim.yank-answer",
		group: "agent",
	},
	{
		key: "?",
		displayKey: "?",
		label: "Edit Vim keybindings…",
		commandId: "gefersonhess.vim.edit-keybindings",
		group: "agent",
	},
];

const HIDDEN_LEADER_ENTRIES: readonly WhichKeyEntry[] = [
	{
		key: ".",
		displayKey: ".",
		label: "Project / workstream / repo…",
		commandId: "gefersonhess.vim.switch-project",
		group: "session",
	},
	{
		key: "shift+;",
		displayKey: ":",
		label: "Command menu",
		commandId: "pi.commands.open",
		group: "session",
	},
	{
		key: "shift+/",
		displayKey: "?",
		label: "Edit Vim keybindings…",
		commandId: "gefersonhess.vim.edit-keybindings",
		group: "agent",
	},
	{
		key: "shift+h",
		displayKey: "H",
		label: "Move pane left",
		commandId: "pi.layout.move-left",
		group: "panes",
	},
	{
		key: "shift+j",
		displayKey: "J",
		label: "Move pane down",
		commandId: "pi.layout.move-down",
		group: "panes",
	},
	{
		key: "shift+k",
		displayKey: "K",
		label: "Move pane up",
		commandId: "pi.layout.move-up",
		group: "panes",
	},
	{
		key: "shift+l",
		displayKey: "L",
		label: "Move pane right",
		commandId: "pi.layout.move-right",
		group: "panes",
	},
	...Array.from({ length: 9 }, (_, i) => ({
		key: String(i + 1),
		displayKey: String(i + 1),
		label: `Go to tab ${i + 1}`,
		commandId: "pi.layout.tab",
		group: "panes" as const,
		args: i + 1,
	})),
];

export function classifyCommandGroup(
	commandId: string,
): WhichKeyEntry["group"] {
	if (
		commandId.startsWith("gefersonhess.vim.toggle-changes") ||
		commandId.startsWith("gefersonhess.vim.toggle-terminal") ||
		commandId.startsWith("gefersonhess.vim.toggle-files") ||
		commandId.startsWith("gefersonhess.vim.toggle-trail") ||
		commandId.startsWith("gefersonhess.vim.toggle-info")
	) {
		return "tools";
	}
	if (
		commandId.startsWith("pi.layout.") ||
		commandId === "pi.coding.close-side-panel"
	) {
		return "panes";
	}
	if (
		commandId.startsWith("pi.coding.") ||
		commandId.startsWith("pi.search.") ||
		commandId.startsWith("pi.commands.") ||
		commandId.startsWith("pi.chrome.") ||
		commandId === "gefersonhess.vim.switch-session" ||
		commandId === "gefersonhess.vim.switch-project"
	) {
		return "session";
	}
	return "agent";
}

function isLeaderFirstStep(
	step: KeyStep,
	leaderKey: LeaderKeyValue,
	insertLeaderKey: InsertLeaderKeyValue,
): boolean {
	if (step.mod || step.shift || step.super) return false;
	if (step.key.kind !== "name") return false;
	const name = step.key.name;
	// Plain leader key (e.g. `space`, `,`, `\`, `;`)
	if (!step.ctrl && !step.alt && (name === leaderKey || name === "space")) {
		return true;
	}
	// Insert-mode leader chord (e.g. `ctrl+space`, `ctrl+;`, `alt+space`)
	if (
		insertLeaderKey === "ctrl+space" &&
		step.ctrl &&
		!step.alt &&
		name === "space"
	)
		return true;
	if (insertLeaderKey === "ctrl+;" && step.ctrl && !step.alt && name === ";")
		return true;
	if (
		insertLeaderKey === "alt+space" &&
		step.alt &&
		!step.ctrl &&
		name === "space"
	)
		return true;
	// Also recognize default `ctrl+space` bindings declared by plugins
	if (step.ctrl && !step.alt && name === "space") return true;
	return false;
}

export function secondStepToKey(step: KeyStep): string | undefined {
	if (step.mod || step.ctrl || step.alt || step.super) return undefined;
	if (step.key.kind !== "name") return undefined;
	const name = step.key.name;
	if (step.shift) {
		if (name === "/") return "?";
		return `shift+${name}`;
	}
	return name;
}

export function formatDisplayKey(secondKey: string): string {
	if (secondKey === "space") return "SPC";
	if (secondKey === "shift+;" || secondKey === ";") return "; / :";
	if (secondKey === "shift+/" || secondKey === "?") return "?";
	if (secondKey.startsWith("shift+") && secondKey.length === 7) {
		return secondKey.slice(6).toUpperCase();
	}
	return secondKey;
}

/**
 * Builds the live Leader table (`<Leader> <key>` and `<InsertLeader> <key>`) from Pi Roam's effective bindings
 * (`bindingsOf(commands, rules)`), merged with `DEFAULT_LEADER_ENTRIES` so any shortcut added, changed or removed in
 * `keybindings.json` or the Keyboard Shortcuts UI (`?modal=pi.chrome.me/keys`) updates Which-Key and Leader dispatch live.
 */
export function buildLiveLeaderEntries(
	byCommand: ReadonlyMap<string, readonly LiveBoundKey[]> | undefined,
	commandTitleOf: (commandId: string) => string | undefined,
	leaderKey: LeaderKeyValue = "space",
	insertLeaderKey: InsertLeaderKeyValue = "ctrl+space",
): {
	readonly visible: readonly WhichKeyEntry[];
	readonly bySecondKey: ReadonlyMap<string, WhichKeyEntry>;
} {
	const adaptedDefaults: readonly WhichKeyEntry[] = DEFAULT_LEADER_ENTRIES.map(
		(entry) =>
			entry.key === "space" && leaderKey !== "space"
				? {
						...entry,
						key: leaderKey,
						displayKey: leaderDisplayLabel(leaderKey),
					}
				: entry,
	);

	if (byCommand === undefined || byCommand.size === 0) {
		const map = new Map<string, WhichKeyEntry>();
		for (const entry of HIDDEN_LEADER_ENTRIES) map.set(entry.key, entry);
		for (const entry of adaptedDefaults) map.set(entry.key, entry);
		if (leaderKey !== "space") {
			const switcher = adaptedDefaults.find(
				(e) => e.commandId === "gefersonhess.vim.switch-session",
			);
			if (switcher !== undefined) map.set("space", switcher);
		}
		return { visible: adaptedDefaults, bySecondKey: map };
	}

	const defaultByCommandAndKey = new Map<string, WhichKeyEntry>();
	for (const entry of [...adaptedDefaults, ...HIDDEN_LEADER_ENTRIES]) {
		defaultByCommandAndKey.set(`${entry.commandId}:${entry.key}`, entry);
	}

	const discoveredByKey = new Map<string, WhichKeyEntry>();
	for (const [commandId, boundKeys] of byCommand) {
		for (const bound of boundKeys) {
			if (bound.steps.length !== 2) continue;
			const [first, second] = bound.steps;
			if (!isLeaderFirstStep(first, leaderKey, insertLeaderKey)) continue;
			const rawSecondKey = secondStepToKey(second);
			if (rawSecondKey === undefined) continue;
			const secondKey =
				rawSecondKey === "space" &&
				commandId === "gefersonhess.vim.switch-session" &&
				leaderKey !== "space"
					? leaderKey
					: rawSecondKey;
			if (discoveredByKey.has(secondKey)) continue;

			const preset =
				defaultByCommandAndKey.get(`${commandId}:${secondKey}`) ??
				adaptedDefaults.find(
					(e) => e.commandId === commandId && e.args === bound.args,
				);
			const label = preset?.label ?? commandTitleOf(commandId) ?? commandId;
			const group = preset?.group ?? classifyCommandGroup(commandId);
			const displayKey =
				preset?.key === secondKey
					? preset.displayKey
					: formatDisplayKey(secondKey);

			discoveredByKey.set(secondKey, {
				key: secondKey,
				displayKey,
				label,
				commandId,
				group,
				...(bound.args !== undefined ? { args: bound.args } : {}),
			});
		}
	}

	// Also include adaptedDefaults for commands that aren't overridden in `byCommand` so the plugin works out-of-the-box
	// even without a custom `keybindings.json`.
	for (const entry of [...adaptedDefaults, ...HIDDEN_LEADER_ENTRIES]) {
		if (!discoveredByKey.has(entry.key)) {
			// Check whether the user explicitly rebound this command to a different leader key.
			const boundList = byCommand.get(entry.commandId);
			const hasAnyLeaderChord =
				boundList?.some(
					(b) =>
						b.steps.length === 2 &&
						isLeaderFirstStep(b.steps[0], leaderKey, insertLeaderKey),
				) ?? false;
			if (!hasAnyLeaderChord) {
				discoveredByKey.set(entry.key, entry);
			}
		}
	}

	const hiddenKeys = new Set(HIDDEN_LEADER_ENTRIES.map((e) => e.key));
	const visible: WhichKeyEntry[] = [];
	const seenVisible = new Set<string>();

	// Preserve canonical order for default entries first, then append any newly added custom user leader chords.
	for (const def of adaptedDefaults) {
		const live = discoveredByKey.get(def.key);
		if (live !== undefined && !hiddenKeys.has(live.key)) {
			visible.push(live);
			seenVisible.add(live.key);
		}
	}
	for (const [key, entry] of discoveredByKey) {
		if (!seenVisible.has(key) && !hiddenKeys.has(key)) {
			visible.push(entry);
			seenVisible.add(key);
		}
	}

	return { visible, bySecondKey: discoveredByKey };
}

export function resolveLeaderEntry(
	secondKey: string,
	liveBySecondKey?: ReadonlyMap<string, WhichKeyEntry>,
): WhichKeyEntry | undefined {
	if (liveBySecondKey !== undefined) {
		const found = liveBySecondKey.get(secondKey);
		if (found !== undefined) return found;
	}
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
 * Matches a `KeyboardEvent`-like input to a second-step key name in `DEFAULT_LEADER_ENTRIES` / `buildLiveLeaderEntries`.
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
	if (event.key === "?") return "?";
	if (event.key.length === 1) {
		const lower = event.key.toLowerCase();
		if (event.shiftKey && /^[a-z]$/.test(lower)) {
			return `shift+${lower}`;
		}
		return lower;
	}
	return undefined;
}
