// The Vault app: the dashboard over the whole main area, a note's text beside it once picked, and a note's chat opened
// as its session with the note in the File pane next to the chat.
import { PI_WORKSPACE, pathSegments, type WorkspaceId } from "@earendil-works/pi-roam/v1";
import { CodingApp } from "@earendil-works/pi-roam/v1/coding";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import {
	AppCannotShow,
	type AppProps,
	DescriptionIcon,
	ErrorLine,
	type Links,
	MenuBookIcon,
	NotAvailable,
	useAction,
	useHeld,
	useLinks,
	useMessages,
} from "@earendil-works/pi-roam/v1/web";
import {
	activatePane,
	applyPaneEdit,
	closePanes,
	groupsOf,
	markPending,
	openPane,
	openPending,
	type Pane,
	type PaneId,
	PaneLayout,
	type PaneNode,
	paneTree,
} from "@earendil-works/pi-roam/v1/web/layout";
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

/** The dashboard's pane; a note's is `note:<its path in the vault>`. */
const DASHBOARD = "vault" as PaneId;
const notePane = (relativePath: string) => `note:${relativePath}` as PaneId;

function VaultAt({ workspace }: { readonly workspace: WorkspaceId }): ReactNode {
	const { t } = useMessages(messages);
	const where = useVaultWhere(workspace);
	const links = useLinks();
	// The app's panes, as the layout draws them: the dashboard, and the notes opened beside it as tabs. Ctrl+h/l (Vim)
	// and the layout's focus keys move between them; the note pressed last is the pending tab, until kept.
	const [tree, setTree] = useState<PaneNode>(() => paneTree([DASHBOARD]));
	const [focused, setFocused] = useState<PaneId>(DASHBOARD);
	const [notes, setNotes] = useState<ReadonlyMap<PaneId, OpenedNote>>(new Map());

	const open = (note: OpenedNote) => {
		const pane = notePane(note.relativePath);
		const beside = groupsOf(tree).find((group) => !group.tabs.includes(DASHBOARD));
		let next: PaneNode;
		let replaced: PaneId | null = null;
		if (beside === undefined) next = markPending(openPane(tree, pane, DASHBOARD), pane).tree;
		else ({ tree: next, replaced } = openPending(tree, pane, beside.paneGroup));
		setTree(next);
		setNotes((was) => {
			const map = new Map(was);
			if (replaced !== null && replaced !== pane) map.delete(replaced);
			map.set(pane, note);
			return map;
		});
		setFocused(pane);
	};
	const close = (closed: readonly PaneId[]) => {
		const after = closePanes(tree, closed, focused);
		setTree(after.tree);
		setFocused(after.focus ?? DASHBOARD);
		setNotes((was) => new Map([...was].filter(([pane]) => !closed.includes(pane))));
	};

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
	const panes: Pane[] = [
		{
			pane: DASHBOARD,
			title: t("appTitle"),
			icon: MenuBookIcon,
			closable: false,
			keepMounted: true,
			content: (
				<div className={styles.appMain}>
					<VaultDashboard
						layout="page"
						onOpen={open}
						onSession={(chat) => openChat(links, where.machine, chat)}
						parent={where.workspace}
						where={where}
					/>
				</div>
			),
		},
		...[...notes].map(([pane, note]) => ({
			pane,
			title: note.relativePath.split("/").at(-1) ?? note.relativePath,
			icon: DescriptionIcon,
			closable: true,
			keepMounted: true,
			content: (
				<NotePreview
					focus={pane === focused}
					key={note.relativePath}
					note={note}
					parent={where.workspace}
					where={where}
				/>
			),
		})),
	];
	return (
		<div className={styles.app} data-vault-app="">
			<PaneLayout
				focused={focused}
				onChange={(edit) => setTree((was) => applyPaneEdit(was, edit))}
				onClose={close}
				onFocus={(pane) => {
					setFocused(pane);
					setTree((was) => activatePane(was, pane));
				}}
				panes={panes}
				tree={tree}
			/>
		</div>
	);
}

/** A note's text, as it is in the file, with its chat one press away. */
function NotePreview({
	where,
	note,
	parent,
	focus,
}: {
	readonly where: Extract<VaultWhere, { readonly kind: "ready" }>;
	readonly note: OpenedNote;
	readonly parent: WorkspaceId;
	/** Whether its pane has the focus: the note's view takes it, so its keys (Vim's among them) are the editor's. */
	readonly focus: boolean;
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
				</div>
			</div>
			<ErrorLine text={load.error ?? chat.error} />
			{detail === undefined ? (
				<div className={styles.note}>{t("loading")}</div>
			) : (
				<NoteViewer
					focus={focus}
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
