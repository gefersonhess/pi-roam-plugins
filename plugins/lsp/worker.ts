import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { WorkerRuntime } from "@earendil-works/pi-roam/v1/worker";
import { switchedTools, switchesTools } from "@earendil-works/pi-roam/v1/worker/harness";
import { LSP_SWITCHES, LspToolsKind } from "./contract.ts";
import { lspPlugin } from "./plugin.ts";
import { LSP_DESCRIPTION, lspTools, shutdownLspClients } from "./src/lsp-tools.ts";

export default defineFacet((host, self) => {
	switchedTools(self, LspToolsKind, lspTools());
	switchesTools(self, LspToolsKind, {
		description: LSP_DESCRIPTION,
		names: LSP_SWITCHES,
		seed: "LSP tools",
	});
	contribute(host, lspPlugin.id("cleanup"), (own) => {
		const runtime = own.registry(WorkerRuntime).value;
		if (!runtime.ending) {
			runtime.atEnd(async () => {
				await shutdownLspClients();
			});
		}
	});
});
