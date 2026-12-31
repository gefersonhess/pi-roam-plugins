import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { SessionStatus } from "@earendil-works/pi-roam/v1/web/sessions";

export type AgentState = "blocked" | "failed" | "done" | "working" | "idle";
export type AgentOrder = "grouped" | "priority";

export type Agent = {
	readonly session: WorkspaceId;
	readonly name: string;
	readonly place: string;
	readonly state: AgentState;
	readonly touchedAt: number;
};

const PRIORITY: Readonly<Record<AgentState, number>> = { blocked: 0, failed: 1, done: 2, working: 3, idle: 4 };

export function agentState(status: SessionStatus, blocked: boolean): AgentState {
	if (blocked) return "blocked";
	return status === "unread" ? "done" : status;
}

export function orderAgents(agents: readonly Agent[], order: AgentOrder): readonly Agent[] {
	return agents.toSorted(
		order === "priority"
			? (a, b) => PRIORITY[a.state] - PRIORITY[b.state] || b.touchedAt - a.touchedAt
			: (a, b) =>
					a.place.localeCompare(b.place) || a.name.localeCompare(b.name) || a.session.localeCompare(b.session),
	);
}
