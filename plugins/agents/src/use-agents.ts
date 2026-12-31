import { MyMarks, PI_WORKSPACE, RequestInbox, RolePlaces, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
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
import { Prioritized, PrioritizedAt, PrioritizedProjects, RecentAgents } from "../contract.ts";
import { agentsPlugin } from "../plugin.ts";
import { type Agent, agentState } from "./agents.ts";

const INBOX_READ = ["revision"] as const;
const INBOX_LIMIT = 100;
const NO_READ = [] as const;
const PLACES_READ = ["list"] as const;
const ALL_SESSIONS = {
	under: PI_WORKSPACE,
	kind: SessionWorkspace.name,
	containers: false,
	makes: "",
	activity: false,
} as const;
const LIST = { workspace: PI_WORKSPACE, screen: agentsPlugin.id("panel") };

export function useAgents(): PagedHold<Agent> {
	const recent = useSelection(RecentAgents, LIST);
	const blocked = useBlockedSessions();
	const rows = recent.kind === "ready" ? recent.rows : [];
	const listed = new Set(rows.map((row) => row.row));
	const unlisted = [...blocked].filter(([session]) => !listed.has(session));
	const names = useTargetNames({ workspaces: [...new Set(rows.map((row) => row.parent))] }).workspaces;
	const places = useHeld(RolePlaces, unlisted.length === 0 ? undefined : ALL_SESSIONS, PLACES_READ);
	const sessions = new Map(
		places.kind === "ready" ? places.held.data.list.rows.map((row) => [row.workspace, row]) : [],
	);
	if (recent.kind !== "ready") return recent;
	return {
		...recent,
		rows: [
			...rows.map((row) => ({
				session: row.row,
				name: row.name,
				project: row.parent,
				place: names.get(row.parent)?.name ?? "",
				state: agentState(markOf(row), blocked.has(row.row)),
				touchedAt: row.touchedAt,
			})),
			...unlisted.flatMap(([session, raisedAt]) => {
				const row = sessions.get(session);
				if (row === undefined) return [];
				const parent = row.path.at(-2);
				return {
					session,
					name: row.name,
					project: parent?.workspace,
					place: parent?.name ?? "",
					state: "blocked" as const,
					touchedAt: raisedAt,
				};
			}),
		],
	};
}

/** The prioritized projects, the most important first, and `prioritize`: put one on top, or take it out. */
export function useProjectRanking() {
	const projects = useSelection(PrioritizedProjects, LIST);
	const hold = useHeld(MyMarks, {}, NO_READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const marks = held?.plain;
	const action = useAction(held);
	return {
		ranking: projects.kind === "ready" ? projects.rows.map((row) => row.row) : [],
		error: action.error,
		prioritize:
			marks &&
			((project: WorkspaceId, prioritized: boolean) =>
				void action.run(async (ctx) => {
					const at = { workspace: project, row: project };
					if (prioritized) await marks.set({ ...at, mark: PrioritizedAt.name, value: Date.now() }, ctx);
					await marks.set({ ...at, mark: Prioritized.name, value: prioritized }, ctx);
				})),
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
