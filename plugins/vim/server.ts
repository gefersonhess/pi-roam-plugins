import { defineFacet } from "@earendil-works/pi-roam/v1";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { InsertLeaderKey, LeaderKey } from "./src/preferences.ts";

export default defineFacet((_host, self) => {
	self.contribute(Preferences, [LeaderKey, InsertLeaderKey]);
});
