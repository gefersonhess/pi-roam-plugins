import { lspPlugin } from "./plugin.ts";

export const messages = lspPlugin.messages({
	en: {
		title: "LSP tools",
		note: "Language server diagnostics and navigation tools backed by Work Pi's lsp.json.",
		hidden: "Disabled here: agents here and below do not get the LSP tools.",
		diagnostics: "Inspect LSP diagnostics for a file",
		hover: "Hover type and documentation at a position",
		definition: "Find symbol definitions",
		references: "Find symbol references",
		symbols: "List document symbols in a file",
	},
});
