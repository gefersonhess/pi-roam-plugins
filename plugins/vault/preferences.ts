// The person's vault: which folder, on which machine, and the dashboard's leader. Declared here for the server (which checks a value written) and
// the page (the rows in Your settings, and the dashboard that reads them).
import { oneOf, str } from "@earendil-works/pi-roam/v1";
import { vaultPlugin } from "./plugin.ts";

/** The vault's folder when none is set: `notes` in the home folder. */
export const DEFAULT_VAULT_ROOT = "~/notes";

/** The vault's folder: a full path, or one starting with `~/` (the machine's home folder). */
export const VaultRootPath = vaultPlugin.preference<string>("vault-root", {
	version: 1,
	schema: str({ max: 2048 }),
	default: DEFAULT_VAULT_ROOT,
});

/** The machine the vault is on, by its name; empty: This device, else the first machine the person may use. */
export const VaultMachine = vaultPlugin.preference<string>("vault-machine", {
	version: 1,
	schema: str({ max: 200 }),
	default: "",
});

export const LOCAL_LEADERS = ["space", ",", "\\", ";"] as const;
export type LocalLeader = (typeof LOCAL_LEADERS)[number];

/** The key that starts the dashboard's chords, apart from the Vim plugin's leader and other plugins' own. */
export const LocalLeader = vaultPlugin.preference<LocalLeader>("local-leader", {
	version: 1,
	schema: oneOf("space", ",", "\\", ";"),
	default: "space",
});
