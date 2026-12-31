import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { defineExtension } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins } from "@earendil-works/pi-roam/v1/worker/harness";
import { headlinePlugin } from "./plugin.ts";
import { nameByTitle } from "./src/naming.ts";
import { WriteTitle } from "./src/writing.ts";

export default defineFacet((host) => {
	contribute(host, headlinePlugin.id("tasks"), (part) => {
		part.contribute(HarnessPlugins, [defineExtension({ name: headlinePlugin.id("agent"), tasks: [WriteTitle] })]);
	});

	nameByTitle(host);
});
