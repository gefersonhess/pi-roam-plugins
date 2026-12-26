import type { IdOf } from "@earendil-works/pi-roam/v1";
import { toolSwitches } from "@earendil-works/pi-roam/v1/harness";
import { lspPlugin } from "./plugin.ts";

export { messages } from "./messages.ts";

export const LSP_SWITCHES = ["diagnostics", "hover", "definition", "references", "symbols"] as const;

export const LspToolsKind = lspPlugin.thing("tools", toolSwitches(LSP_SWITCHES, "LSP tools"));

export type LspToolsId = IdOf<typeof LspToolsKind>;
