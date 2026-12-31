// Where the person's vault is, as the page finds it: their folder (Your settings) on their machine (the one named in
// Your settings, else This device, else the first machine they may use at the place).
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { useWorkspace } from "@earendil-works/pi-roam/v1/web";
import { useMachines } from "@earendil-works/pi-roam/v1/web/environments";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { VaultMachine, VaultRootPath } from "../preferences.ts";

/** The vault's object's params, or why there are none yet. */
export type VaultWhere =
	| { readonly kind: "loading" }
	| { readonly kind: "none"; readonly why: string | undefined }
	| {
			readonly kind: "ready";
			readonly workspace: WorkspaceId;
			/** The place above `workspace` (none: Pi). */
			readonly parent: WorkspaceId | null;
			readonly machine: MachineId;
			readonly root: string;
	  };

/** The name This device's machine row has. */
const THIS_DEVICE = "this device";

/** Where the vault is for a reader at `workspace` (`PI_WORKSPACE` too: the place's own id is the object's). */
export function useVaultWhere(workspace: WorkspaceId): VaultWhere {
	const [root] = usePreference(VaultRootPath);
	const [named] = usePreference(VaultMachine);
	const place = useWorkspace(workspace, ["info"]);
	// Machines by the place's own id: Pi's alias (`PI_WORKSPACE`) names no place there.
	const machines = useMachines(place.kind === "ready" ? place.held.data.info.workspace : workspace);
	switch (place.kind) {
		case "loading":
			return { kind: "loading" };
		case "unavailable":
			return { kind: "none", why: place.why };
		case "failed":
			return { kind: "none", why: place.error };
		case "ready":
			break;
	}
	const { info } = place.held.data;
	switch (machines.kind) {
		case "loading":
			return { kind: "loading" };
		case "unavailable":
			return { kind: "none", why: machines.why };
		case "failed":
			return { kind: "none", why: machines.error };
		case "ready": {
			const usable = machines.rows.filter((row) => row.access === "use");
			const wanted = named.trim().toLowerCase();
			const row =
				(wanted === "" ? undefined : usable.find((machine) => machine.name.toLowerCase() === wanted)) ??
				usable.find((machine) => machine.name.toLowerCase() === THIS_DEVICE) ??
				usable[0];
			return row === undefined
				? { kind: "none", why: undefined }
				: {
						kind: "ready",
						workspace: info.workspace,
						parent: info.parent,
						machine: row.machine,
						root: root.trim() || "~/notes",
					};
		}
	}
}
