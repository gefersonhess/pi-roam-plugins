import { defineFacet } from "@earendil-works/pi-roam/v1";
import { switchesValue } from "@earendil-works/pi-roam/v1/harness";
import { serveToolSwitches } from "@earendil-works/pi-roam/v1/server/harness";
import { LSP_SWITCHES, LspToolsKind } from "./contract.ts";
import { lspPlugin } from "./plugin.ts";

const LspSwitches = lspPlugin.thingValue(LspToolsKind, "switches", switchesValue(LSP_SWITCHES));

export default defineFacet((host) => {
	serveToolSwitches(host, LspToolsKind, LSP_SWITCHES, LspSwitches);
});
