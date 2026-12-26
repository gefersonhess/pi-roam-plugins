import { agentTool, bool, described, int, obj, opt, str } from "@earendil-works/pi-roam/v1";
import { answered, type CodeModeTool, defineTool } from "@earendil-works/pi-roam/v1/worker/harness";
import { LspToolsKind } from "../contract.ts";
import { runDiagnostics, runNavigation, shutdownAllLspClients } from "./lsp-client.ts";

export const LSP_DESCRIPTION =
	"LSP tools: language server diagnostics, hover, definition, references and document symbols (gopls, vtsls, pyright, rust-analyzer).";

const PathParam = described(str({ min: 1, max: 4096 }), "File path, relative to the working directory or absolute.");
const LineParam = described(int({ min: 0, max: 1_000_000 }), "Zero-based line number.");
const CharacterParam = described(int({ min: 0, max: 100_000 }), "Zero-based UTF-16 character offset.");
const TextAnswer = obj({ output: str() });

function toolName(name: string): string {
	return agentTool(LspToolsKind.name, name);
}

export function lspTools(): readonly CodeModeTool[] {
	return [
		defineTool({
			name: toolName("diagnostics"),
			description: "Refreshes `path` in matching LSP servers and returns latest diagnostics (`{ output }`).",
			parameters: obj({ path: PathParam }),
			structuredOutputSchema: TextAnswer,
			replay: "safe",
			execute: async ({ path }, api) => {
				const cwd = api.env?.cwd ?? process.cwd();
				return answered({ output: await runDiagnostics(cwd, path) });
			},
		}),
		defineTool({
			name: toolName("hover"),
			description: "Requests hover type and documentation at `(path, line, character)` from the matching LSP server.",
			parameters: obj({ path: PathParam, line: LineParam, character: CharacterParam }),
			structuredOutputSchema: TextAnswer,
			replay: "safe",
			execute: async ({ path, line, character }, api) => {
				const cwd = api.env?.cwd ?? process.cwd();
				return answered({ output: await runNavigation(cwd, path, { kind: "hover", line, character }) });
			},
		}),
		defineTool({
			name: toolName("definition"),
			description: "Requests symbol definition locations at `(path, line, character)` from the matching LSP server.",
			parameters: obj({ path: PathParam, line: LineParam, character: CharacterParam }),
			structuredOutputSchema: TextAnswer,
			replay: "safe",
			execute: async ({ path, line, character }, api) => {
				const cwd = api.env?.cwd ?? process.cwd();
				return answered({ output: await runNavigation(cwd, path, { kind: "definition", line, character }) });
			},
		}),
		defineTool({
			name: toolName("references"),
			description: "Requests symbol reference locations at `(path, line, character)` from the matching LSP server.",
			parameters: obj({
				path: PathParam,
				line: LineParam,
				character: CharacterParam,
				includeDeclaration: opt(described(bool(), "Include the symbol's declaration in the results.")),
			}),
			structuredOutputSchema: TextAnswer,
			replay: "safe",
			execute: async ({ path, line, character, includeDeclaration }, api) => {
				const cwd = api.env?.cwd ?? process.cwd();
				return answered({
					output: await runNavigation(cwd, path, {
						kind: "references",
						line,
						character,
						includeDeclaration: includeDeclaration ?? false,
					}),
				});
			},
		}),
		defineTool({
			name: toolName("symbols"),
			description: "Requests document symbols for `path` from the matching LSP server.",
			parameters: obj({ path: PathParam }),
			structuredOutputSchema: TextAnswer,
			replay: "safe",
			execute: async ({ path }, api) => {
				const cwd = api.env?.cwd ?? process.cwd();
				return answered({ output: await runNavigation(cwd, path, { kind: "symbols" }) });
			},
		}),
	];
}

export async function shutdownLspClients(): Promise<void> {
	await shutdownAllLspClients();
}
