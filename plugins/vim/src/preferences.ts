import { oneOf } from "@earendil-works/pi-roam/v1";
import { vimPlugin } from "../plugin.ts";

export const LEADER_KEYS = ["space", ",", "\\", ";"] as const;
export type LeaderKeyValue = (typeof LEADER_KEYS)[number];

export const INSERT_LEADER_KEYS = [
	"ctrl+space",
	"ctrl+;",
	"alt+space",
	"none",
] as const;
export type InsertLeaderKeyValue = (typeof INSERT_LEADER_KEYS)[number];

export const INSERT_ESCAPE_KEYS = ["none", "jk", "kj", "jj"] as const;
export type InsertEscapeKeyValue = (typeof INSERT_ESCAPE_KEYS)[number];

/** Normal-mode Leader key (used outside text fields and in Composer Normal mode). */
export const LeaderKey = vimPlugin.preference<LeaderKeyValue>("leader-key", {
	version: 1,
	schema: oneOf("space", ",", "\\", ";"),
	default: "space",
});

/** Insert-mode & Terminal Leader chord (works anywhere, including inside the composer and terminal). */
export const InsertLeaderKey = vimPlugin.preference<InsertLeaderKeyValue>(
	"insert-leader-key",
	{
		version: 1,
		schema: oneOf("ctrl+space", "ctrl+;", "alt+space", "none"),
		default: "ctrl+space",
	},
);

/** Optional two-key chord that leaves Insert mode when typed quickly (within 200ms). */
export const InsertEscapeKey = vimPlugin.preference<InsertEscapeKeyValue>(
	"insert-escape-key",
	{
		version: 1,
		schema: oneOf("none", "jk", "kj", "jj"),
		default: "none",
	},
);

/** Returns the `KeyboardEvent.key` string corresponding to a `LeaderKeyValue`. */
export function leaderEventKey(leader: LeaderKeyValue): string {
	return leader === "space" ? " " : leader;
}

/** Human-readable cap label for a `LeaderKeyValue`. */
export function leaderDisplayLabel(leader: LeaderKeyValue): string {
	return leader === "space" ? "SPC" : leader;
}

/** Human-readable label for an `InsertLeaderKeyValue`. */
export function insertLeaderDisplayLabel(leader: InsertLeaderKeyValue): string {
	switch (leader) {
		case "ctrl+space":
			return "Ctrl+Space";
		case "ctrl+;":
			return "Ctrl+;";
		case "alt+space":
			return "Alt+Space";
		case "none":
			return "Disabled";
	}
}

/** Returns the two characters of an `InsertEscapeKeyValue`, or `null` when disabled. */
export function insertEscapePair(
	escapeKey: InsertEscapeKeyValue,
): readonly [string, string] | null {
	switch (escapeKey) {
		case "jk":
			return ["j", "k"];
		case "kj":
			return ["k", "j"];
		case "jj":
			return ["j", "j"];
		case "none":
			return null;
	}
}

/** Whether a `KeyboardEvent` matches the configured `InsertLeaderKeyValue`. */
export function matchesInsertLeader(
	event: {
		readonly key: string;
		readonly code?: string;
		readonly ctrlKey?: boolean;
		readonly metaKey?: boolean;
		readonly altKey?: boolean;
		readonly shiftKey?: boolean;
	},
	insertLeader: InsertLeaderKeyValue,
): boolean {
	if (insertLeader === "none") return false;
	if (event.metaKey || event.shiftKey) return false;
	switch (insertLeader) {
		case "ctrl+space":
			return (
				Boolean(event.ctrlKey) &&
				!event.altKey &&
				(event.code === "Space" || event.key === " ")
			);
		case "ctrl+;":
			return (
				Boolean(event.ctrlKey) &&
				!event.altKey &&
				(event.key === ";" || event.code === "Semicolon")
			);
		case "alt+space":
			return (
				Boolean(event.altKey) &&
				!event.ctrlKey &&
				(event.code === "Space" || event.key === " ")
			);
	}
}
