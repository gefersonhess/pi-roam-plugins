import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { CheckRow, TerminalIcon } from "@earendil-works/pi-roam/v1/web";
import { switchesPage } from "@earendil-works/pi-roam/v1/web/harness";
import { LSP_SWITCHES, LspToolsKind } from "./contract.ts";
import { messages } from "./messages.ts";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	switchesPage(self, LspToolsKind, {
		makeRow: CheckRow,
		title: messages.message("title"),
		icon: TerminalIcon,
		switches: LSP_SWITCHES,
		note: messages.message("note"),
		hiddenLine: messages.message("hidden"),
		labels: {
			diagnostics: { label: messages.message("diagnostics") },
			hover: { label: messages.message("hover") },
			definition: { label: messages.message("definition") },
			references: { label: messages.message("references") },
			symbols: { label: messages.message("symbols") },
		},
	});
});
