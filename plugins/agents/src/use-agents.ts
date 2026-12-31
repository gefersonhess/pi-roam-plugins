import { PI_WORKSPACE, RequestInbox, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	PageConnection,
	type PagedHold,
	useAction,
	useHeld,
	useRegistry,
	useSelection,
	useTargetNames,
} from "@earendil-works/pi-roam/v1/web";
import { markOf } from "@earendil-works/pi-roam/v1/web/sessions";
import { useEffect, useState } from "react";
import { RecentAgents } from "../contract.ts";
import { agentsPlugin } from "../plugin.ts";
import { type Agent, agentState } from "./agents.ts";

const INBOX_READ = ["revision"] as const;
const INBOX_LIMIT = 100;
const LIST = { workspace: PI_WORKSPACE, screen: agentsPlugin.id("panel") };

export function useAgents(): PagedHold<Agent> {
	const recent = useSelection(RecentAgents, LIST);
	const blocked = useBlockedSessions();
	const rows = recent.kind === "ready" ? recent.rows : [];
	const listed = new Set(rows.map((row) => row.row));
	const unlisted = [...blocked].filter(([session]) => !listed.has(session));
	const names = useTargetNames({
		workspaces: [...new Set([...rows.map((row) => row.parent), ...unlisted.map(([session]) => session)])],
	}).workspaces;
	if (recent.kind !== "ready") return recent;
	return {
		...recent,
		rows: [
			...rows.map((row) => ({
				session: row.row,
				name: row.name,
				place: names.get(row.parent)?.name ?? "",
				state: agentState(markOf(row), blocked.has(row.row)),
				touchedAt: row.touchedAt,
			})),
			...unlisted.map(([session, raisedAt]) => ({
				session,
				name: names.get(session)?.name ?? "",
				place: "",
				state: "blocked" as const,
				touchedAt: raisedAt,
			})),
		],
	};
}

/** A session row's facts don't say that its agent waits for an answer; only the person's request inbox does. */
function useBlockedSessions(): ReadonlyMap<WorkspaceId, number> {
	const hold = useHeld(RequestInbox, {}, INBOX_READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const revision = held?.data.revision;
	const connection = useRegistry(PageConnection);
	const connected = connection === undefined || connection === "connected";
	const { overlap } = useAction(held);
	const [blocked, setBlocked] = useState<ReadonlyMap<WorkspaceId, number>>(new Map());

	// biome-ignore lint/correctness/useExhaustiveDependencies: a new revision means the inbox's rows changed.
	useEffect(() => {
		if (held === undefined || !connected) return;
		let active = true;
		void overlap((ctx) => held.plain.actionablePage({ limit: INBOX_LIMIT }, ctx)).then((reply) => {
			if (!active || reply.kind !== "done") return;
			setBlocked(
				new Map(
					reply.value.rows.flatMap((row) =>
						row.conversation === undefined ? [] : [[row.conversation.session, row.raisedAt] as const],
					),
				),
			);
		});
		return () => {
			active = false;
		};
	}, [held, revision, connected, overlap]);

	return blocked;
}
