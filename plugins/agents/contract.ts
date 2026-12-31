import { anyOf, attention, touchedWithin, unread } from "@earendil-works/pi-roam/v1";
import { ReadAt, SessionSummary, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import { agentsPlugin } from "./plugin.ts";

const DAY_MS = 24 * 60 * 60 * 1000;

export const RecentAgents = agentsPlugin.selection("recent", {
	kinds: [SessionWorkspace],
	depth: "below",
	where: anyOf(attention("working"), unread(ReadAt, SessionSummary.field("answeredAt")), touchedWithin(DAY_MS)),
	sort: [{ by: "touchedAt", dir: "desc" }],
});
