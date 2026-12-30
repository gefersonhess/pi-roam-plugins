// Shared background poller status schema, human-readable summaries, and relative timestamps.
// Used by `gefersonhess.mene`, `gefersonhess.zane`, and `gefersonhess.github`.

import { int, obj, oneOf, opt, type Static, str } from "@earendil-works/pi-roam/v1";

export type Tone = "running" | "pass" | "warn" | "fail" | "muted";

export const PollerState = oneOf("idle", "ok", "failing", "off");
export type PollerState = Static<typeof PollerState>;

/** Background poller health snapshot for dashboard headers and `CodingRailRows` sidebar items. */
export const PollerStatus = obj({
	state: PollerState,
	checkedAt: int({ min: 0 }),
	repos: int({ min: 0 }),
	started: int({ min: 0 }),
	retried: int({ min: 0 }),
	error: opt(str({ max: 500 })),
});
export type PollerStatus = Static<typeof PollerStatus>;

export const IDLE_POLLER: PollerStatus = {
	state: "idle",
	checkedAt: 0,
	repos: 0,
	started: 0,
	retried: 0,
};

export interface PollerWordsExtra {
	readonly repos?: number;
	readonly started?: number;
	readonly retried?: number;
	readonly error?: string;
}

/** Formats a `PollerStatus` into plain words + semantic tone (never color-only). */
export function pollerWords(
	state: PollerState,
	checkedAt: number,
	extra?: PollerWordsExtra,
	nowMs: number = Date.now(),
): { readonly text: string; readonly tone: Tone } {
	if (state === "off") return { text: "Auto-poll off", tone: "warn" };
	if (state === "idle") return { text: "Waiting for first check", tone: "muted" };

	const when = timeAgo(checkedAt, nowMs);
	if (state === "failing") {
		const why = extra?.error ? `: ${extra.error}` : "";
		return { text: `Polling failing ${when}${why}`, tone: "fail" };
	}

	const started = extra?.started ?? 0;
	const retried = extra?.retried ?? 0;
	const what =
		started === 0
			? "nothing new"
			: `${String(started)} run${started === 1 ? "" : "s"} started${
					retried > 0 ? ` (${String(retried)} retr${retried === 1 ? "y" : "ies"})` : ""
				}`;
	const repos = extra?.repos === undefined ? "" : `${String(extra.repos)} repos · `;
	return { text: `Checked ${repos}${when} · ${what}`, tone: "pass" };
}

/** Shortens "github.concur.com/strat/kms-lite" -> "strat/kms-lite". */
export function shortRepo(repo: string): string {
	const cleaned = repo
		.replace(/^https?:\/\//, "")
		.replace(/\.git$/, "")
		.replace(/\/+$/, "");
	return cleaned.split("/").slice(-2).join("/");
}

/** Concise relative timestamp ("just now", "4m ago", "2h ago", "3d ago"). */
export function timeAgo(at: number | string | undefined, nowMs: number = Date.now()): string {
	if (at === undefined || at === "") return "";
	const ms = typeof at === "number" ? at : Date.parse(at);
	if (!Number.isFinite(ms)) return "";
	const diff = Math.max(0, nowMs - ms);
	const min = Math.floor(diff / 60_000);
	if (min < 1) return "just now";
	if (min < 60) return `${String(min)}m ago`;
	const hours = Math.floor(min / 60);
	if (hours < 24) return `${String(hours)}h ago`;
	const days = Math.floor(hours / 24);
	return `${String(days)}d ago`;
}
