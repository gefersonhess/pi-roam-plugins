import { defineFacet } from "@earendil-works/pi-roam/v1";
import { serveMarks, serveSelections } from "@earendil-works/pi-roam/v1/server";
import { Prioritized, PrioritizedAt, PrioritizedProjects, RecentAgents } from "./contract.ts";

export default defineFacet((host) => {
	serveMarks(host, [Prioritized, PrioritizedAt]);
	serveSelections(host, [RecentAgents, PrioritizedProjects]);
});
