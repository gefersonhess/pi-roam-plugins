// A note shown in the app by the File pane's viewers: the Markdown plugin's editor where it is on (opening in Read,
// saving as you type), else the first viewer of `.md` files, else its plain text.
import type { Context, WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { ErrorLine, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { FileViewers, type ViewedFile, type ViewerStatus } from "@earendil-works/pi-roam/v1/web/files";
import { type ReactNode, useMemo, useState } from "react";
import styles from "./vault.module.css";

/** The Markdown plugin's viewer: the one a note opens in when it is on. */
const MARKDOWN_EDITOR = "gefersonhess.markdown.editor";

export type NoteViewerProps = {
	readonly workspace: WorkspaceId;
	readonly machine: MachineId;
	/** The note's full path on the machine. */
	readonly path: string;
	readonly name: string;
	/** The note's text as the vault reads it, for viewers that ask for it. */
	readonly read: (ctx: Context) => Promise<string>;
	/** Shown while no viewer of Markdown files is on. */
	readonly fallback: ReactNode;
};

export function NoteViewer({ workspace, machine, path, name, read, fallback }: NoteViewerProps): ReactNode {
	const viewers = useRegistry(FileViewers);
	const [status, setStatus] = useState<ViewerStatus>({ kind: "loading" });
	const viewer = useMemo(() => {
		const all = [...(viewers?.values() ?? [])]
			.map((item) => item.value)
			.filter((one) => one.extensions.includes("md"));
		return all.find((one) => one.viewer === MARKDOWN_EDITOR) ?? all[0];
	}, [viewers]);
	// The file as the File pane hands it to a viewer. Its download address names the place and machine, which the
	// Markdown editor reads to save the note where it is.
	const file = useMemo<ViewedFile>(
		() => ({
			name,
			path,
			size: 0,
			text: read,
			url: async () =>
				`/x/pi.files/download/${[workspace, machine, ...path.split("/").filter(Boolean)].map(encodeURIComponent).join("/")}`,
			page: async () => {
				throw new Error("vault: a note has no page");
			},
		}),
		[workspace, machine, path, name, read],
	);
	if (viewer === undefined) return fallback;
	const View = viewer.component;
	return (
		<div className={styles.viewer} data-vault-viewer={viewer.viewer}>
			{status.kind === "failed" ? <ErrorLine text={status.text} /> : null}
			<View file={file} onStatus={setStatus} />
		</div>
	);
}
