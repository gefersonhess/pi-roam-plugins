// Shared Pi Roam run-conversation lifecycle policies extracted from `gefersonhess.zane`:
// - Reuse existing run conversation on retry when still alive; mint a fresh session otherwise.
// - Auto-archive finished/skipped/discarded run sessions once their turn completes or exceeds busy cap.
// - Seed an interactive debugging conversation (`startConversation`) for runs that have no session yet.

import type { SessionId } from "@earendil-works/pi-roam/v1";

/** Default cap (30 min) after which a finished run's still-busy session is archived anyway. */
export const DEFAULT_ARCHIVE_BUSY_TIMEOUT_MS = 30 * 60 * 1000;

export type RunLifecycleOutcome = "queued" | "running" | "ok" | "skipped" | "failed" | "discarded";

export interface AutoArchiveCheckInput {
	readonly outcome: RunLifecycleOutcome;
	readonly sessionId: SessionId | undefined;
	readonly sessionArchived: boolean;
	readonly sessionBusy: boolean;
	readonly endedAtMs: number | undefined;
	readonly nowMs?: number;
	readonly busyTimeoutMs?: number;
}

/**
 * Decides whether a run's conversation should be archived right now:
 * - Only terminal non-retrying outcomes (`ok`, `skipped`, `discarded`) auto-archive.
 * - `failed` runs keep their conversation open until retried or explicitly discarded.
 * - Waits until the agent finishes its turn unless `busyTimeoutMs` has elapsed since `endedAtMs`.
 */
export function shouldAutoArchiveRun(input: AutoArchiveCheckInput): boolean {
	if (!input.sessionId || input.sessionArchived) return false;
	if (input.outcome !== "ok" && input.outcome !== "skipped" && input.outcome !== "discarded") {
		return false;
	}
	if (!input.sessionBusy) return true;
	if (input.endedAtMs === undefined) return false;
	const now = input.nowMs ?? Date.now();
	const timeout = input.busyTimeoutMs ?? DEFAULT_ARCHIVE_BUSY_TIMEOUT_MS;
	return now - input.endedAtMs >= timeout;
}

export interface RetrySessionChoice {
	readonly mode: "reuse" | "create";
	readonly sessionId?: SessionId;
}

/**
 * Retry-in-place policy: reuse the run's existing conversation when it still exists and isn't archived;
 * otherwise create a new conversation in the same space.
 */
export function resolveRetrySession(
	existingSessionId: SessionId | undefined,
	sessionAlive: boolean,
	sessionArchived: boolean,
): RetrySessionChoice {
	if (existingSessionId && sessionAlive && !sessionArchived) {
		return { mode: "reuse", sessionId: existingSessionId };
	}
	return { mode: "create" };
}

export interface DebugConversationContext {
	readonly pluginTitle: string;
	readonly runTitle: string;
	readonly runId: string;
	readonly repo?: string;
	readonly outcome: string;
	readonly summary?: string;
	readonly recentErrors?: readonly string[];
}

/** Builds a concise, grounded opening prompt for `startConversation` on a run without an active session. */
export function buildDebugConversationPrompt(ctx: DebugConversationContext): string {
	const lines: string[] = [
		`This conversation was opened from ${ctx.pluginTitle} to inspect run \`${ctx.runId}\` (${ctx.runTitle}).`,
		`Status: ${ctx.outcome}${ctx.repo ? ` · Repo: ${ctx.repo}` : ""}.`,
	];
	if (ctx.summary?.trim()) {
		lines.push(`Summary: ${ctx.summary.trim()}`);
	}
	if (ctx.recentErrors && ctx.recentErrors.length > 0) {
		lines.push("Recent error events:");
		for (const err of ctx.recentErrors.slice(0, 8)) {
			lines.push(`- ${err}`);
		}
	}
	lines.push("Do not re-run the pipeline automatically; wait for instructions or help diagnose what happened.");
	return lines.join("\n");
}
