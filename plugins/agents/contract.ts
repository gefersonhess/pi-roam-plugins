import {
	anyOf,
	attention,
	bool,
	type EpochMs,
	int,
	marked,
	NO_TIME,
	touchedWithin,
	unread,
} from "@earendil-works/pi-roam/v1";
import { ReadAt, SessionSummary, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { agentsPlugin } from "./plugin.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

export const RecentAgents = agentsPlugin.selection("recent", {
	kinds: [SessionWorkspace],
	depth: "below",
	where: anyOf(attention("working"), unread(ReadAt, SessionSummary.field("answeredAt")), touchedWithin(DAY_MS)),
	sort: [{ by: "touchedAt", dir: "desc" }],
});

/** A person's own marks on a project. Two, because a Selection can filter on a mark's exact value only. */
export const Prioritized = agentsPlugin.mark("prioritized", bool(), false);
export const PrioritizedAt = agentsPlugin.mark("prioritized-at", int<EpochMs>({ min: 0 }), NO_TIME);

export const PrioritizedProjects = agentsPlugin.selection("prioritized-projects", {
	kinds: "all",
	depth: "below",
	where: marked(Prioritized, true),
	sort: [{ by: "mark", mark: PrioritizedAt.name, dir: "desc" }],
});
