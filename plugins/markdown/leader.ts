// The note's own leader: the Local leader setting (by default the vimrc's `mapleader`, else Space), then a key or two. One table for the note, read from the
// vimrc's leader maps that run an ex command (`nmap <Space>cp :toggle_source<CR>`) and the editor's defaults below it
// (the vimrc's win where both name the same keys). Read view runs it itself (`editor.tsx`); in Vim's Normal mode Vim
// runs the same maps (`vim-setup.ts`). The Vim plugin's leader, Ctrl+Space, stays Pi's everywhere.
import { type EditorAction, type Resolved, resolve } from "./actions.ts";
import type { LocalLeader } from "./preferences.ts";
import type { Vimrc } from "./vimrc.ts";

/** One leader chord: its keys after the leader, what it is called, and what it does. */
export type LeaderEntry = {
	readonly keys: readonly string[];
	readonly label: string;
	readonly resolved: Resolved;
};

/** The leader's keys in Vim's spelling. */
export const SPACE = "<Space>";

/** The editor's own chords, there unless the vimrc maps the same keys. */
export const LEADER_DEFAULTS: readonly {
	readonly keys: string;
	readonly label: string;
	readonly action: EditorAction;
}[] = [
	{ keys: "vr", label: "Read", action: "viewRead" },
	{ keys: "vw", label: "Write", action: "viewWrite" },
	{ keys: "vl", label: "Live", action: "viewLive" },
	{ keys: "vb", label: "Both", action: "viewBoth" },
	{ keys: "cp", label: "Live ↔ Write", action: "toggleSource" },
	{ keys: "cP", label: "Read ↔ Live", action: "togglePreview" },
	{ keys: "z", label: "Zen mode", action: "zen" },
	{ keys: "o", label: "Outline", action: "outline" },
];

/** The note's leader: the key `setting` picks, else the vimrc's `mapleader`, else Space (Vim's own `\` is no leader by itself). */
export function leaderOf(vimrc: Vimrc | undefined, setting: LocalLeader): string {
	if (setting === "space") return SPACE;
	if (setting !== "vimrc") return setting;
	return vimrc === undefined || vimrc.leader === "\\" ? SPACE : vimrc.leader;
}

/** `keys` (Vim's spelling: `cp`, `<C-x>`, `<Space>`) as one token per key. */
export function keyTokens(keys: string): string[] {
	const out: string[] = [];
	for (let i = 0; i < keys.length; i++) {
		const close = keys[i] === "<" ? keys.indexOf(">", i) : -1;
		if (close > i + 1) {
			out.push(keys.slice(i, close + 1));
			i = close;
		} else out.push(keys[i] ?? "");
	}
	return out;
}

/** A pressed key as a token of `keyTokens`: a printable key as it is, else `<Name>`. */
export function tokenOf(key: string, ctrl: boolean): string | undefined {
	if (key === " ") return ctrl ? "<C-Space>" : SPACE;
	if (key.length === 1) return ctrl ? `<C-${key}>` : key;
	if (key === "Enter") return "<CR>";
	if (key === "Tab") return "<Tab>";
	return undefined;
}

/** The leader table under `leader` for `vimrc` (none: the defaults alone). */
export function leaderTable(vimrc: Vimrc | undefined, leader: string): LeaderEntry[] {
	const entries = new Map<string, LeaderEntry>();
	for (const { keys, label, action } of LEADER_DEFAULTS)
		entries.set(keys, { keys: keyTokens(keys), label, resolved: { kind: "editor", action } });
	if (vimrc !== undefined) {
		const exmaps = new Map(vimrc.exmaps.map((exmap) => [exmap.name, exmap.action]));
		for (const map of vimrc.maps) {
			if (map.mode !== "normal" && map.mode !== "all") continue;
			if (!map.keys.startsWith(leader) || map.keys.length === leader.length) continue;
			const ex = /^:(\w+)<CR>$/i.exec(map.to.trim());
			const action = ex === null ? undefined : exmaps.get(ex[1] ?? "");
			if (ex === null || action === undefined) continue;
			const keys = map.keys.slice(leader.length);
			entries.set(keys, {
				keys: keyTokens(keys),
				label: (ex[1] ?? "").replace(/_/g, " "),
				resolved: resolve(action),
			});
		}
	}
	return [...entries.values()];
}

/** What the keys pressed after the leader name: a chord to run, more to come (the next keys, each a chord or a group), or nothing. */
export type LeaderStep =
	| { readonly kind: "run"; readonly entry: LeaderEntry }
	| { readonly kind: "more"; readonly next: readonly { readonly key: string; readonly label: string }[] }
	| { readonly kind: "none" };

/** The step `pressed` (the keys after the leader so far) reaches in `table`. */
export function leaderStep(table: readonly LeaderEntry[], pressed: readonly string[]): LeaderStep {
	const starts = (entry: LeaderEntry) => pressed.every((key, i) => entry.keys[i] === key);
	const exact = table.find((entry) => entry.keys.length === pressed.length && starts(entry));
	const longer = table.filter((entry) => entry.keys.length > pressed.length && starts(entry));
	if (exact !== undefined && longer.length === 0) return { kind: "run", entry: exact };
	if (longer.length === 0) return { kind: "none" };
	const next = new Map<string, string>();
	for (const entry of longer) {
		const key = entry.keys[pressed.length] ?? "";
		const ends = entry.keys.length === pressed.length + 1;
		if (ends) next.set(key, entry.label);
		else if (!next.has(key)) next.set(key, "+more");
	}
	return {
		kind: "more",
		next: [...next].map(([key, label]) => ({ key, label })).sort((a, b) => a.key.localeCompare(b.key)),
	};
}
