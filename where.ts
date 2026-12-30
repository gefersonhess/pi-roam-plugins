// Where the File pane's file is: the place it is opened through and its machine. A viewer is given the file, not its
// machine (`FileViewerProps`); the download address `ViewedFile.url` answers carries both
// (`/x/pi.files/download/<workspace>/<machine>/<path…>`, the files plugin's `downloadPath`), so the editor reads them off
// it once, when it opens. Asked of Pi Roam: `machine` and `workspace` on `ViewedFile`; this file goes when it has them.
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";

/** Where a file shows: its place and machine. */
export type Where = { readonly workspace: WorkspaceId; readonly machine: MachineId };

/** The files plugin's download route, in the address. */
const DOWNLOAD = ["x", "pi.files", "download"];

/** Where file `path` is, read off its download address `url`; `undefined` where it isn't one of the file. */
export function whereIn(url: string, path: string): Where | undefined {
	let pathname: string;
	try {
		pathname = new URL(url, "http://page").pathname;
	} catch {
		return undefined;
	}
	const segments = pathname
		.split("/")
		.filter((segment) => segment !== "")
		.map((segment) => {
			try {
				return decodeURIComponent(segment);
			} catch {
				return segment;
			}
		});
	const start = segments.findIndex((_, i) => DOWNLOAD.every((part, j) => segments[i + j] === part));
	if (start === -1) return undefined;
	const [workspace, machine, ...names] = segments.slice(start + DOWNLOAD.length);
	if (workspace === undefined || machine === undefined) return undefined;
	// The address names this file: its path's names follow the machine.
	if (`/${names.join("/")}` !== path) return undefined;
	return { workspace: workspace as WorkspaceId, machine: machine as MachineId };
}
