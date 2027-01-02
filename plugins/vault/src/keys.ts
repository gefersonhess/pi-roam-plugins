// The dashboard's keys, as a TUI's: a cursor over its items (cards and rows marked `data-item`, in columns `data-col`)
// moved by j/k and h/l, and the dashboard's own leader (Space, or the Local leader setting's), whose chords act on the item under the cursor or the
// dashboard. Pi's leader, Ctrl+Space (the Vim plugin's), stays Pi's: the dashboard owns its keys (`data-keys-own`) but
// that one.

/** One chord after the leader: its keys, its name, and what it does (`command`, the dashboard's handler's name for it). */
export type DashboardChord = { readonly keys: string; readonly label: string; readonly command: DashboardCommand };

export type DashboardCommand =
	| "new"
	| "journal"
	| "refresh"
	| "chat"
	| "statusNext"
	| "statusBack"
	| "priorityNext"
	| "priorityBack"
	| "showDone"
	| "search"
	| "tab:tasks"
	| "tab:matrix"
	| "tab:actions"
	| "tab:notes"
	| "tab:tags"
	| "tab:chats";

export const DASHBOARD_CHORDS: readonly DashboardChord[] = [
	{ keys: "n", label: "New note", command: "new" },
	{ keys: "j", label: "Journal entry", command: "journal" },
	{ keys: "r", label: "Refresh", command: "refresh" },
	{ keys: "c", label: "Chat about it", command: "chat" },
	{ keys: "s", label: "Status: next", command: "statusNext" },
	{ keys: "S", label: "Status: back", command: "statusBack" },
	{ keys: "p", label: "Priority: next", command: "priorityNext" },
	{ keys: "P", label: "Priority: back", command: "priorityBack" },
	{ keys: "d", label: "Show or hide done", command: "showDone" },
	{ keys: "/", label: "Search notes", command: "search" },
	{ keys: "tt", label: "Tasks", command: "tab:tasks" },
	{ keys: "tm", label: "Matrix", command: "tab:matrix" },
	{ keys: "ta", label: "Actions", command: "tab:actions" },
	{ keys: "tn", label: "Notes", command: "tab:notes" },
	{ keys: "tg", label: "Tags", command: "tab:tags" },
	{ keys: "tc", label: "Chats", command: "tab:chats" },
];

/** What the keys after the leader reach: a chord, more keys (each next one and its name), or nothing. */
export type ChordStep =
	| { readonly kind: "run"; readonly chord: DashboardChord }
	| { readonly kind: "more"; readonly next: readonly { readonly key: string; readonly label: string }[] }
	| { readonly kind: "none" };

export function chordStep(pressed: string): ChordStep {
	const exact = DASHBOARD_CHORDS.find((chord) => chord.keys === pressed);
	if (exact !== undefined) return { kind: "run", chord: exact };
	const longer = DASHBOARD_CHORDS.filter((chord) => chord.keys.startsWith(pressed));
	if (longer.length === 0) return { kind: "none" };
	const next = new Map<string, string>();
	for (const chord of longer) {
		const key = chord.keys[pressed.length] ?? "";
		next.set(key, chord.keys.length === pressed.length + 1 ? chord.label : (next.get(key) ?? "+tabs"));
	}
	return { kind: "more", next: [...next].map(([key, label]) => ({ key, label })) };
}

/** An item as the dashboard marks it. */
export type ItemAt = { readonly key: string; readonly col: number };

/** The items in `root`, in the page's order, with their columns. */
export function itemsIn(root: ParentNode): ItemAt[] {
	return [...root.querySelectorAll<HTMLElement>("[data-item]")].map((element) => ({
		key: element.dataset.item ?? "",
		col: Number(element.dataset.col ?? 0),
	}));
}

/** A move of the cursor: down or up its column, to a column beside, to the first or last. */
export type Move = "down" | "up" | "left" | "right" | "first" | "last" | "pageDown" | "pageUp";

/**
 * The item `move` goes to from `at` among `items` (none: the first). Left and right go to the column beside that has
 * items, to the row nearest the one the cursor is on.
 */
export function moved(items: readonly ItemAt[], at: string | undefined, move: Move): string | undefined {
	if (items.length === 0) return undefined;
	const current = items.find((item) => item.key === at);
	if (current === undefined) return items[0]?.key;
	const column = items.filter((item) => item.col === current.col);
	const row = column.indexOf(current);
	const inColumn = (index: number) => column[Math.max(0, Math.min(column.length - 1, index))]?.key;
	switch (move) {
		case "down":
			return inColumn(row + 1);
		case "up":
			return inColumn(row - 1);
		case "pageDown":
			return inColumn(row + 10);
		case "pageUp":
			return inColumn(row - 10);
		case "first":
			return inColumn(0);
		case "last":
			return inColumn(column.length - 1);
		case "left":
		case "right": {
			const cols = [...new Set(items.map((item) => item.col))].sort((a, b) => a - b);
			const next = cols[cols.indexOf(current.col) + (move === "left" ? -1 : 1)];
			if (next === undefined) return current.key;
			const beside = items.filter((item) => item.col === next);
			return beside[Math.min(row, beside.length - 1)]?.key ?? current.key;
		}
	}
}

/** The value after `value` in `values` (`step` 1) or before it (-1), round. */
export function cycled(values: readonly string[], value: string, step: 1 | -1): string | undefined {
	if (values.length === 0) return undefined;
	const at = values.indexOf(value);
	return values[(at + step + values.length) % values.length];
}
