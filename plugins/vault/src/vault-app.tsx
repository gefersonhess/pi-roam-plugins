// The Vault app: the dashboard over the whole main area, a note's text beside it once picked, and a note's chat opened
// as its session with the note in the File pane next to the chat.
import { PI_WORKSPACE, pathSegments, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import {
	AppCannotShow,
	type AppProps,
	ErrorLine,
	type Links,
	NotAvailable,
	useAction,
	useHeld,
	useLinks,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import { type ReactNode, useEffect, useState } from "react";
import { type NoteDetailDto, type StartNoteConversationResult, VaultApp, VaultController } from "../contract.ts";
import { messages } from "../messages.ts";
import { type OpenedNote, VaultDashboard } from "./dashboard.tsx";
import { NoteViewer } from "./note-viewer.tsx";
import styles from "./vault.module.css";
import { useVaultWhere, type VaultWhere } from "./where.ts";

/** The File pane's part: a note opened in a session shows there, in the person's Markdown viewer. */
const FILE_PANE = "pi.files.file";

/** Opens chat `chat` in the coding app, its note in the File pane beside the transcript. */
export function openChat(links: Links, machine: MachineId, chat: StartNoteConversationResult): void {
	links.open(
		{ kind: "workspace", workspace: chat.session },
		{ kind: "app", app: CodingApp, piece: ["~side", FILE_PANE, machine, ...pathSegments(chat.fullPath)] },
	);
}

export function VaultAppView({ root, focus }: AppProps): ReactNode {
	if (root === null && focus !== null) return <AppCannotShow app={VaultApp} target={focus} />;
	return <VaultAt workspace={root ?? PI_WORKSPACE} />;
}

function VaultAt({ workspace }: { readonly workspace: WorkspaceId }): ReactNode {
	const { t } = useMessages(messages);
	const where = useVaultWhere(workspace);
	const links = useLinks();
	const [note, setNote] = useState<OpenedNote | undefined>(undefined);
	switch (where.kind) {
		case "loading":
			return <div className={styles.app}>{t("loading")}</div>;
		case "none":
			return (
				<div className={styles.app}>
					<ErrorLine text={where.why ?? t("noMachine")} />
				</div>
			);
		case "ready":
			break;
	}
	return (
		<div className={styles.app} data-vault-app="">
			<div className={styles.appMain}>
				<VaultDashboard
					layout="page"
					onOpen={setNote}
					onSession={(chat) => openChat(links, where.machine, chat)}
					parent={where.workspace}
					where={where}
				/>
			</div>
			{note === undefined ? null : (
				<NotePreview
					key={note.relativePath}
					note={note}
					onClose={() => setNote(undefined)}
					parent={where.workspace}
					where={where}
				/>
			)}
		</div>
	);
}

/** A note's text, as it is in the file, with its chat one press away. */
function NotePreview({
	where,
	note,
	parent,
	onClose,
}: {
	readonly where: Extract<VaultWhere, { readonly kind: "ready" }>;
	readonly note: OpenedNote;
	readonly parent: WorkspaceId;
	readonly onClose: () => void;
}): ReactNode {
	const { t } = useMessages(messages);
	const links = useLinks();
	const hold = useHeld(VaultController, { workspace: where.workspace, machine: where.machine, root: where.root }, []);
	const plain = hold.kind === "ready" ? hold.held.plain : undefined;
	const load = useAction(plain);
	const chat = useAction(plain);
	const [detail, setDetail] = useState<NoteDetailDto | undefined>(undefined);

	useEffect(() => {
		if (plain === undefined || load.pending || detail !== undefined) return;
		void load
			.run((ctx) => plain.readNote({ relativePath: note.relativePath }, ctx))
			.then((result) => {
				if (result.kind === "done") setDetail(result.value);
			});
	}, [plain, load, detail, note.relativePath]);

	if (hold.kind === "unavailable") return <NotAvailable />;
	return (
		<aside aria-label={note.title} className={styles.preview} data-vault-preview="">
			<div className={styles.previewHead}>
				<div className={styles.headText}>
					<strong>{note.title}</strong>
					<span className={styles.path}>{note.relativePath}</span>
				</div>
				<div className={styles.headActions}>
					<button
						className={styles.primary}
						disabled={plain === undefined || chat.pending}
						onClick={() => {
							if (plain === undefined) return;
							void chat
								.run((ctx) => plain.startNoteConversation({ relativePath: note.relativePath, parent }, ctx))
								.then((result) => {
									if (result.kind === "done") openChat(links, where.machine, result.value);
								});
						}}
						type="button"
					>
						{t("chat")}
					</button>
					<button className={styles.button} onClick={onClose} type="button">
						{t("close")}
					</button>
				</div>
			</div>
			<ErrorLine text={load.error ?? chat.error} />
			{detail === undefined ? (
				<div className={styles.note}>{t("loading")}</div>
			) : (
				<NoteViewer
					fallback={<pre className={styles.text}>{detail.content}</pre>}
					machine={where.machine}
					name={note.relativePath.split("/").at(-1) ?? note.relativePath}
					path={detail.fullPath}
					read={async () => detail.content}
					workspace={where.workspace}
				/>
			)}
		</aside>
	);
}
