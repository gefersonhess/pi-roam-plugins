import { defineFacet } from "@earendil-works/pi-roam/v1";
import { Components, componentOf } from "@earendil-works/pi-roam/v1/web";
import { RailFootView } from "@earendil-works/pi-roam/v1/web/coding";
import { AgentsFoot } from "./src/agents-foot.tsx";

export default defineFacet((_host, self) => {
	self.contribute(Components, [componentOf(RailFootView, AgentsFoot, { replaces: true })]);
});
