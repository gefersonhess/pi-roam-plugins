// Where the File pane showing a file is: the session (the workspace the address names) and the machine of the File
// pane's piece (`/w/<ids…>/-/~side/pi.files.file/<machine>/<path…>`). A viewer is given the file, not its machine
// (`FileViewerProps`), so it reads the address once, when it opens: the File pane it opens in is the one shown.
// Asked of Pi Roam: `machine` and `workspace` on `ViewedFile`; this file goes when it has them.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";

/** Where file `path` shows: its session and machine, or nothing where the address doesn't say. */
export type Where = { readonly workspace: WorkspaceId; readonly machine: MachineId };

/** The segments the address reserves after the workspaces' ids. */
const RESERVED = new Set(["-", "settings", "t", "p", "g"]);

/** The File pane's part in the address. */
const FILE_PANE = "pi.files.file";

/** Where file `path` shows, read off `address` (a page's path); `undefined` where it names no File pane of the file. */
export function whereIn(address: string, path: string): Where | undefined {
	const segments = address
		.split("?")[0]
		?.split("/")
		.filter((segment) => segment !== "")
		.map((segment) => {
			try {
				return decodeURIComponent(segment);
			} catch {
				return segment;
			}
		});
	if (segments === undefined || segments[0] !== "w") return undefined;
	const after = segments.slice(1);
	const end = after.findIndex((segment) => RESERVED.has(segment) || segment.startsWith("~"));
	const ids = end === -1 ? after : after.slice(0, end);
	const workspace = ids.at(-1);
	if (workspace === undefined) return undefined;
	const pane = segments.lastIndexOf(FILE_PANE);
	const machine = pane === -1 ? undefined : segments[pane + 1];
	if (machine === undefined) return undefined;
	// The pane shows this file: its path's names follow the machine.
	const named = `/${segments.slice(pane + 2).join("/")}`;
	if (named !== path) return undefined;
	return { workspace: workspace as WorkspaceId, machine: machine as MachineId };
}
