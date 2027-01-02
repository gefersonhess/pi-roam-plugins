// The vault's dashboard: its tasks as a board and a matrix, the open action items of its meetings, its notes, its tags
// and where each comes from, and the notes' 1:1 chats. The Vault app and the Vault pane both draw it; each says how a
// note opens (`onOpen`) and where a chat goes (`onSession`).
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import {
	ErrorLine,
	NotAvailable,
	SheetFrame,
	useAction,
	useHeld,
	useMessages,
	useRegistry,
	useSheet,
} from "@earendil-works/pi-roam/v1/web";
import { CommandMenu, commandsAt, runCommand } from "@earendil-works/pi-roam/v1/web/kit";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import {
	createContext,
	type KeyboardEvent,
	type ReactNode,
	useContext,
	useEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import {
	type CreateFromTemplateInput,
	type MeetingActionItemDto,
	type StartNoteConversationResult,
	type TemplateKind,
	VaultController,
	type VaultNoteSummaryDto,
	type VaultSnapshotDto,
	type VaultTaskItemDto,
} from "../contract.ts";
import { messages } from "../messages.ts";
import { LocalLeader } from "../preferences.ts";
import { type ChordStep, chordStep, cycled, type DashboardCommand, itemsIn, type Move, moved } from "./keys.ts";
import styles from "./vault.module.css";
import type { VaultWhere } from "./where.ts";

type Ready = Extract<VaultWhere, { readonly kind: "ready" }>;
type Say = ReturnType<typeof useSay>["t"];
type Plain = ReturnType<typeof useVault>["plain"];

/** A note as a host opens it. */
export type OpenedNote = { readonly relativePath: string; readonly fullPath: string; readonly title: string };

export type DashboardProps = {
	readonly where: Ready;
	/** Where a note's chat is made: a place holding sessions. */
	readonly parent: WorkspaceId;
	/** `page`: the app's whole main area; `pane`: a session's side pane (narrower, one column). */
	readonly layout: "page" | "pane";
	readonly onOpen: (note: OpenedNote) => void;
	readonly onSession: (chat: StartNoteConversationResult) => void;
};

const TABS = ["tasks", "matrix", "actions", "notes", "tags", "chats"] as const;
type Tab = (typeof TABS)[number];
const TAB_TITLE = {
	tasks: "tabTasks",
	matrix: "tabMatrix",
	actions: "tabActions",
	notes: "tabNotes",
	tags: "tabTags",
	chats: "tabChats",
} as const;

/** The item under the dashboard's cursor (`data-item`), for the items to mark themselves. */
const Cursor = createContext<string | undefined>(undefined);

/** Whether `key` is the item under the cursor: its `data-cursor`. */
function useAtCursor(key: string): true | undefined {
	return useContext(Cursor) === key ? true : undefined;
}

/** Plain keys that move the cursor. */
const MOVES: Readonly<Record<string, Move>> = {
	j: "down",
	ArrowDown: "down",
	k: "up",
	ArrowUp: "up",
	h: "left",
	ArrowLeft: "left",
	l: "right",
	ArrowRight: "right",
	G: "last",
	End: "last",
	Home: "first",
};

/** Ctrl and a Vim direction: the pane beside, as the Vim plugin's Ctrl+h/j/k/l (which leaves the dashboard its keys). */
const PANE_KEYS: Readonly<Record<string, string>> = {
	h: "pi.layout.focus-left",
	l: "pi.layout.focus-right",
	k: "pi.layout.focus-up",
	j: "pi.layout.focus-down",
};

function useSay() {
	return useMessages(messages);
}

/** The vault's object as the dashboard reads it. */
function useVault(where: Ready) {
	const hold = useHeld(VaultController, { workspace: where.workspace, machine: where.machine, root: where.root }, [
		"snapshot",
		"status",
	]);
	return { hold, plain: hold.kind === "ready" ? hold.held.plain : undefined };
}

/** Full path of a note in the vault. */
export function fullPathOf(snapshot: VaultSnapshotDto, relativePath: string): string {
	return `${snapshot.root.replace(/\/+$/, "")}/${relativePath}`;
}

/** Today as `YYYY-MM-DD`, and the day a week after. */
function days(): { readonly today: string; readonly week: string } {
	const iso = (d: Date) =>
		`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
	const now = new Date();
	const later = new Date(now);
	later.setDate(now.getDate() + 7);
	return { today: iso(now), week: iso(later) };
}

export function VaultDashboard(props: DashboardProps): ReactNode {
	const { t } = useSay();
	const { hold, plain } = useVault(props.where);
	const [tab, setTab] = useState<Tab>("tasks");
	const sheet = useSheet();
	const [startKind, setStartKind] = useState<TemplateKind>("task");
	const refresh = useAction(plain);
	const keyed = useAction(plain);
	const menu = useRegistry(CommandMenu);
	const [showDone, setShowDone] = useState(false);
	const [cursor, setCursor] = useState<string | undefined>(undefined);
	const [leader, setLeader] = useState<string | null>(null);
	const [localLeader] = usePreference(LocalLeader);
	const leaderName = localLeader === "space" ? "Space" : localLeader;
	const gPending = useRef(false);
	const root = useRef<HTMLDivElement>(null);
	// The focus starts here, and comes back here when given to the pane around (a pane move, a press on its edge).
	// biome-ignore lint/correctness/useExhaustiveDependencies: the element is there once the hold is ready
	useEffect(() => {
		const own = root.current;
		if (own === null) return;
		const into = (event: FocusEvent) => {
			const at = event.target;
			if (!(at instanceof HTMLElement) || own.contains(at) || !at.contains(own)) return;
			queueMicrotask(() => {
				if (document.activeElement === at) own.focus({ preventScroll: true });
			});
		};
		document.addEventListener("focusin", into);
		if (!own.contains(document.activeElement)) requestAnimationFrame(() => own.focus({ preventScroll: true }));
		return () => document.removeEventListener("focusin", into);
	}, [hold.kind]);
	// The cursor on an item that shows: the first one where it is on none (a tab changed, a row gone), kept in sight.
	useEffect(() => {
		const own = root.current;
		if (own === null) return;
		const items = itemsIn(own);
		if (cursor === undefined || !items.some((item) => item.key === cursor)) {
			const first = items[0]?.key;
			if (first !== cursor) setCursor(first);
			return;
		}
		own.querySelector(`[data-cursor]`)?.scrollIntoView({ block: "nearest" });
	});

	switch (hold.kind) {
		case "loading":
			return <div className={styles.note}>{t("loading")}</div>;
		case "unavailable":
			return hold.why === undefined ? <NotAvailable /> : <ErrorLine text={hold.why} />;
		case "failed":
			return <ErrorLine text={hold.error} />;
		case "ready":
			break;
	}
	const { snapshot, status } = hold.held.data;
	const live = plain;
	if (live === undefined) return null;
	const openNew = (kind: TemplateKind) => {
		setStartKind(kind);
		sheet.open("new");
	};
	const focusHere = () => requestAnimationFrame(() => root.current?.focus({ preventScroll: true }));
	const under = (): HTMLElement | null =>
		cursor === undefined ? null : (root.current?.querySelector<HTMLElement>(`[data-cursor]`) ?? null);
	const showTab = (name: Tab) => {
		setTab(name);
		setCursor(undefined);
	};
	const taskUnder = () => {
		const path = under()?.dataset.task;
		return path === undefined ? undefined : snapshot?.tasks.find((task) => task.path === path);
	};
	const changeTask = (field: "status" | "priority", step: 1 | -1) => {
		const task = taskUnder();
		if (task === undefined || snapshot === null) return;
		const config = snapshot.taskConfig;
		const values =
			field === "status"
				? [...config.customStatuses].sort((a, b) => a.order - b.order).map((each) => each.value)
				: [...config.customPriorities].sort((a, b) => b.weight - a.weight).map((each) => each.value);
		const value = cycled(values, field === "status" ? task.status : task.priority, step);
		if (value === undefined) return;
		void keyed.overlap((ctx) => live.updateTask({ relativePath: task.path, [field]: value }, ctx));
	};
	const run = (command: DashboardCommand) => {
		if (command.startsWith("tab:")) return showTab(command.slice(4) as Tab);
		switch (command) {
			case "new":
				return openNew("task");
			case "journal":
				return openNew("journal");
			case "refresh":
				return void refresh.run((ctx) => live.refresh({}, ctx));
			case "chat": {
				const path = under()?.dataset.path;
				if (path === undefined) return;
				return void keyed
					.run((ctx) => live.startNoteConversation({ relativePath: path, parent: props.parent }, ctx))
					.then((result) => {
						if (result.kind === "done") props.onSession(result.value);
					});
			}
			case "statusNext":
				return changeTask("status", 1);
			case "statusBack":
				return changeTask("status", -1);
			case "priorityNext":
				return changeTask("priority", 1);
			case "priorityBack":
				return changeTask("priority", -1);
			case "showDone":
				return setShowDone((was) => !was);
			case "search":
				setTab("notes");
				return requestAnimationFrame(() =>
					root.current?.querySelector<HTMLInputElement>("[data-vault-search]")?.focus(),
				);
		}
	};
	const open = () => {
		const element = under();
		if (element === null || snapshot === null) return;
		if (element.dataset.tagRow !== undefined) {
			element.querySelector("button")?.click();
			return setCursor(itemsIn(root.current ?? element).find((item) => item.col === 1)?.key ?? cursor);
		}
		const path = element.dataset.path;
		if (path !== undefined) props.onOpen(noteOf(snapshot, path, element.dataset.title ?? path));
	};
	const toggleAction = () => {
		const element = under();
		const meeting = element?.dataset.meeting;
		const line = Number(element?.dataset.line);
		if (meeting === undefined || !Number.isInteger(line)) return;
		void keyed.overlap((ctx) => live.toggleMeetingAction({ meetingPath: meeting, lineIndex: line }, ctx));
	};
	const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
		if (event.metaKey || event.altKey || event.nativeEvent.isComposing) return;
		const target = event.target as HTMLElement;
		const done = () => {
			event.preventDefault();
			event.stopPropagation();
		};
		// In a field (the search, a status picked with the mouse): its keys, but Esc and Enter come back to the items.
		if (target.closest("input:not([type=checkbox]), select, textarea") !== null) {
			if (event.key === "Escape" || (event.key === "Enter" && target.matches("[data-vault-search]"))) {
				done();
				setCursor(undefined);
				focusHere();
			}
			return;
		}
		if (event.ctrlKey) {
			const pane = PANE_KEYS[event.key];
			if (pane !== undefined) {
				const handled = commandsAt(root.current).find((each) => each.command === pane);
				if (handled !== undefined) {
					done();
					runCommand(handled.command, () => handled.handler.run(undefined), menu);
				}
			} else if (event.key === "d" || event.key === "u") {
				done();
				setCursor(moved(itemsIn(root.current ?? document), cursor, event.key === "d" ? "pageDown" : "pageUp"));
			}
			return;
		}
		if (leader !== null) {
			done();
			if (event.key === "Escape" || event.key.length !== 1) return setLeader(null);
			const step: ChordStep = chordStep(leader + event.key);
			if (step.kind === "more") return setLeader(leader + event.key);
			setLeader(null);
			if (step.kind === "run") run(step.chord.command);
			return;
		}
		if (gPending.current) {
			gPending.current = false;
			if (event.key === "g") {
				done();
				return setCursor(moved(itemsIn(root.current ?? document), cursor, "first"));
			}
		}
		if (event.key === (localLeader === "space" ? " " : localLeader)) {
			done();
			return setLeader("");
		}
		const move = MOVES[event.key];
		if (move !== undefined) {
			done();
			return setCursor(moved(itemsIn(root.current ?? document), cursor, move));
		}
		const tabAt = "123456".indexOf(event.key);
		if (tabAt >= 0 && TABS[tabAt] !== undefined) {
			done();
			return showTab(TABS[tabAt]);
		}
		switch (event.key) {
			case "g":
				done();
				gPending.current = true;
				return;
			case "Enter":
			case "o":
				done();
				return open();
			case "x":
				done();
				return toggleAction();
			case "/":
				done();
				return run("search");
			case "[":
			case "]": {
				done();
				const at = TABS.indexOf(tab) + (event.key === "[" ? -1 : 1);
				return showTab(TABS[(at + TABS.length) % TABS.length] ?? "tasks");
			}
			case "Escape":
				if (leader !== null) done();
				return;
		}
	};
	const leaderStep = leader === null ? undefined : chordStep(leader);

	return (
		<Cursor.Provider value={cursor}>
			<div
				aria-label={t("appTitle")}
				className={styles.dashboard}
				data-keys-own=""
				data-layout={props.layout}
				data-vault-dashboard=""
				onKeyDown={onKeyDown}
				// A press or a jump hint (the Vim plugin's `f`, which clicks) puts the cursor on its item.
				onClickCapture={(event) => {
					const item = (event.target as HTMLElement).closest<HTMLElement>("[data-item]");
					if (item?.dataset.item !== undefined) setCursor(item.dataset.item);
				}}
				ref={root}
				role="application"
				tabIndex={-1}
			>
				<header className={styles.head}>
					<div className={styles.headText}>
						<span className={styles.path} title={snapshot?.root ?? props.where.root}>
							{snapshot?.root ?? props.where.root}
						</span>
						{snapshot === null ? null : (
							<span className={styles.muted}>
								{t("notesCount", snapshot.totalNotes)} ·{" "}
								{t("tasksCount", snapshot.tasks.filter((task) => !task.isCompleted).length)} ·{" "}
								{t("actionsCount", snapshot.meetingActions.length)}
							</span>
						)}
					</div>
					<div className={styles.headActions}>
						<button className={styles.button} onClick={() => openNew("journal")} tabIndex={-1} type="button">
							{t("journal")}
						</button>
						<button className={styles.primary} onClick={() => openNew("task")} tabIndex={-1} type="button">
							{t("newNote")}
						</button>
						<button
							aria-busy={refresh.pending}
							className={styles.button}
							onClick={() => void refresh.run((ctx) => live.refresh({}, ctx))}
							tabIndex={-1}
							type="button"
						>
							{t("refresh")}
						</button>
					</div>
				</header>
				<ErrorLine text={refresh.error} />
				{status.phase === "failed" ? (
					<div className={styles.problem} role="alert">
						<strong>{t("failedRead")}</strong>
						<span>{status.error}</span>
						<span className={styles.muted}>{t("setRoot")}</span>
					</div>
				) : null}
				<div aria-label={t("appTitle")} className={styles.tabs} role="tablist">
					{TABS.map((name) => (
						<button
							aria-selected={tab === name}
							className={styles.tab}
							key={name}
							onClick={() => showTab(name)}
							tabIndex={-1}
							role="tab"
							type="button"
						>
							{t(TAB_TITLE[name])}
						</button>
					))}
				</div>
				<section className={styles.body} role="tabpanel">
					{snapshot === null ? (
						status.phase === "loading" ? (
							<div className={styles.note}>{t("loading")}</div>
						) : null
					) : (
						<TabBody
							{...props}
							plain={live}
							setShowDone={setShowDone}
							showDone={showDone}
							snapshot={snapshot}
							tab={tab}
						/>
					)}
				</section>
				{sheet.isOpen("new") ? (
					<SheetFrame
						onClose={() => {
							sheet.close();
							focusHere();
						}}
						title={t("newTitle")}
					>
						<NewNoteForm
							initialKind={startKind}
							onDone={(note) => {
								sheet.close();
								if (note !== undefined) props.onOpen(note);
								else focusHere();
							}}
							plain={live}
						/>
					</SheetFrame>
				) : null}
				<ErrorLine text={keyed.error} />
				<footer className={styles.keys} data-vault-keys="">
					{leaderStep?.kind === "more" ? (
						<>
							<span className={styles.path}>{[leaderName, ...leader!.split("")].join(" ")}</span>
							<ul>
								{leaderStep.next.map(({ key, label }) => (
									<li key={key}>
										<kbd>{key}</kbd> {label}
									</li>
								))}
							</ul>
						</>
					) : (
						<span className={styles.muted}>{t("keysHint", leaderName)}</span>
					)}
				</footer>
			</div>
		</Cursor.Provider>
	);
}

type BodyProps = DashboardProps & {
	readonly tab: Tab;
	readonly showDone: boolean;
	readonly setShowDone: (value: boolean) => void;
	readonly snapshot: VaultSnapshotDto;
	readonly plain: NonNullable<Plain>;
};

function TabBody(props: BodyProps): ReactNode {
	switch (props.tab) {
		case "tasks":
			return <TaskBoard {...props} />;
		case "matrix":
			return <TaskMatrix {...props} />;
		case "actions":
			return <MeetingActions {...props} />;
		case "notes":
			return <NoteList {...props} />;
		case "tags":
			return <TagExplorer {...props} />;
		case "chats":
			return <Chats {...props} />;
	}
}

/** Opens a note's chat: the one it has, else a new one. */
function useChat(props: BodyProps) {
	const action = useAction(props.plain);
	const chat = (relativePath: string) =>
		void action
			.run((ctx) => props.plain.startNoteConversation({ relativePath, parent: props.parent }, ctx))
			.then((result) => {
				if (result.kind === "done") props.onSession(result.value);
			});
	return { chat, action };
}

function noteOf(snapshot: VaultSnapshotDto, path: string, title: string): OpenedNote {
	return { relativePath: path, fullPath: fullPathOf(snapshot, path), title };
}

// Tasks -------------------------------------------------------------------------------------------------------------

function TaskBoard(props: BodyProps): ReactNode {
	const { t } = useSay();
	const { snapshot, showDone, setShowDone } = props;
	const columns = useMemo(() => {
		const statuses = [...snapshot.taskConfig.customStatuses].sort((a, b) => a.order - b.order);
		const shown = statuses.filter((status) => showDone || !status.isCompleted);
		const triage = snapshot.tasks.filter((task) => task.needsTriage);
		return [
			...(triage.length > 0 ? [{ value: "~triage", label: t("triage"), tasks: triage }] : []),
			...shown.map((status) => ({
				value: status.value,
				label: status.label,
				tasks: snapshot.tasks.filter((task) => !task.needsTriage && task.status === status.value),
			})),
		];
	}, [snapshot, showDone, t]);

	return (
		<div className={styles.stack}>
			<label className={styles.check}>
				<input
					checked={showDone}
					onChange={(event) => setShowDone(event.target.checked)}
					tabIndex={-1}
					type="checkbox"
				/>
				{t("showDone")}
			</label>
			<div className={styles.board}>
				{columns.map((column, col) => (
					<div className={styles.column} data-status={column.value} key={column.value}>
						<div className={styles.columnHead}>
							<span>{column.label}</span>
							<span className={styles.count}>{column.tasks.length}</span>
						</div>
						{column.tasks.length === 0 ? <div className={styles.muted}>{t("noTasks")}</div> : null}
						{column.tasks.map((task) => (
							<TaskCard {...props} col={col} key={task.path} task={task} />
						))}
					</div>
				))}
			</div>
		</div>
	);
}

function TaskCard(props: BodyProps & { readonly task: VaultTaskItemDto; readonly col: number }): ReactNode {
	const { t } = useSay();
	const { task, snapshot, plain } = props;
	const change = useAction(plain);
	const { chat, action } = useChat(props);
	const { today } = days();
	const overdue = task.due !== undefined && !task.isCompleted && task.due < today;
	const atCursor = useAtCursor(`task:${task.path}`);
	return (
		<article
			className={styles.card}
			data-col={props.col}
			data-cursor={atCursor}
			data-item={`task:${task.path}`}
			data-path={task.path}
			data-task={task.path}
			data-title={task.title}
		>
			<button
				className={styles.cardTitle}
				tabIndex={-1}
				onClick={() => props.onOpen(noteOf(snapshot, task.path, task.title))}
				type="button"
			>
				{task.title}
			</button>
			<div className={styles.meta}>
				<span className={styles.badge} data-priority={task.priority}>
					{task.priorityLabel}
				</span>
				{task.due === undefined ? null : (
					<span className={overdue ? styles.bad : styles.muted}>
						{overdue ? t("overdue", task.due) : t("due", task.due)}
					</span>
				)}
				{task.scheduled === undefined ? null : (
					<span className={styles.muted}>{t("scheduled", task.scheduled)}</span>
				)}
				{task.tags.map((tag) => (
					<span className={styles.tag} key={tag}>
						#{tag}
					</span>
				))}
			</div>
			<div className={styles.cardActions}>
				<select
					aria-label={t("status")}
					tabIndex={-1}
					className={styles.select}
					disabled={change.pending}
					onChange={(event) =>
						void change.overlap((ctx) =>
							plain.updateTask({ relativePath: task.path, status: event.target.value }, ctx),
						)
					}
					value={task.needsTriage ? "" : task.status}
				>
					{task.needsTriage ? <option value="">{task.statusLabel}</option> : null}
					{snapshot.taskConfig.customStatuses.map((status) => (
						<option key={status.value} value={status.value}>
							{status.label}
						</option>
					))}
				</select>
				<select
					aria-label={t("priority")}
					tabIndex={-1}
					className={styles.select}
					disabled={change.pending}
					onChange={(event) =>
						void change.overlap((ctx) =>
							plain.updateTask({ relativePath: task.path, priority: event.target.value }, ctx),
						)
					}
					value={task.priority}
				>
					{snapshot.taskConfig.customPriorities.map((priority) => (
						<option key={priority.value} value={priority.value}>
							{priority.label}
						</option>
					))}
				</select>
				<button
					className={styles.link}
					disabled={action.pending}
					onClick={() => chat(task.path)}
					tabIndex={-1}
					type="button"
				>
					{t("chat")}
				</button>
			</div>
			<ErrorLine text={change.error ?? action.error} />
		</article>
	);
}

function TaskMatrix(props: BodyProps): ReactNode {
	const { t } = useSay();
	const { snapshot } = props;
	const { week } = days();
	const quadrants = useMemo(() => {
		const active = snapshot.tasks.filter((task) => !task.isCompleted);
		const important = (task: VaultTaskItemDto) => task.priorityWeight >= 2;
		const soon = (task: VaultTaskItemDto) =>
			(task.due !== undefined && task.due <= week) || (task.scheduled !== undefined && task.scheduled <= week);
		return [
			{
				id: "do",
				title: t("matrixDoNow"),
				hint: t("matrixDoNowHint"),
				tasks: active.filter((x) => important(x) && soon(x)),
			},
			{
				id: "plan",
				title: t("matrixSchedule"),
				hint: t("matrixScheduleHint"),
				tasks: active.filter((x) => important(x) && !soon(x)),
			},
			{
				id: "soon",
				title: t("matrixSoon"),
				hint: t("matrixSoonHint"),
				tasks: active.filter((x) => !important(x) && soon(x)),
			},
			{
				id: "later",
				title: t("matrixLater"),
				hint: t("matrixLaterHint"),
				tasks: active.filter((x) => !important(x) && !soon(x)),
			},
		];
	}, [snapshot, week, t]);
	return (
		<div className={styles.matrix}>
			{quadrants.map((quadrant, col) => (
				<div className={styles.quadrant} data-quadrant={quadrant.id} key={quadrant.id}>
					<div className={styles.columnHead}>
						<span>{quadrant.title}</span>
						<span className={styles.count}>{quadrant.tasks.length}</span>
					</div>
					<div className={styles.muted}>{quadrant.hint}</div>
					{quadrant.tasks.map((task) => (
						<TaskCard {...props} col={col} key={task.path} task={task} />
					))}
				</div>
			))}
		</div>
	);
}

// Meeting actions ---------------------------------------------------------------------------------------------------

function MeetingActions(props: BodyProps): ReactNode {
	const { t } = useSay();
	const groups = useMemo(() => {
		const byMeeting = new Map<string, MeetingActionItemDto[]>();
		for (const item of props.snapshot.meetingActions) {
			const list = byMeeting.get(item.meetingPath) ?? [];
			list.push(item);
			byMeeting.set(item.meetingPath, list);
		}
		return [...byMeeting.entries()].sort(([, a], [, b]) =>
			(b[0]?.meetingDate ?? "").localeCompare(a[0]?.meetingDate ?? ""),
		);
	}, [props.snapshot]);
	if (groups.length === 0) return <div className={styles.note}>{t("noActions")}</div>;
	return (
		<div className={styles.stack}>
			{groups.map(([path, items]) => (
				<div className={styles.group} key={path}>
					<button
						className={styles.groupTitle}
						onClick={() => props.onOpen(noteOf(props.snapshot, path, items[0]?.meetingTitle ?? path))}
						tabIndex={-1}
						type="button"
					>
						{items[0]?.meetingTitle ?? path}
						{items[0]?.meetingDate === undefined ? null : (
							<span className={styles.muted}> · {items[0].meetingDate}</span>
						)}
					</button>
					{items.map((item) => (
						<ActionItem item={item} key={`${item.meetingPath}:${item.lineIndex}`} plain={props.plain} />
					))}
				</div>
			))}
		</div>
	);
}

function ActionItem({ item, plain }: { readonly item: MeetingActionItemDto; readonly plain: NonNullable<Plain> }) {
	const action = useAction(plain);
	const atCursor = useAtCursor(`action:${item.meetingPath}:${item.lineIndex}`);
	return (
		<div
			className={styles.item}
			data-col={0}
			data-cursor={atCursor}
			data-item={`action:${item.meetingPath}:${item.lineIndex}`}
			data-line={item.lineIndex}
			data-meeting={item.meetingPath}
			data-path={item.meetingPath}
			data-title={item.meetingTitle}
		>
			<label className={styles.check}>
				<input
					checked={item.checked}
					tabIndex={-1}
					disabled={action.pending}
					onChange={() =>
						void action.run((ctx) =>
							plain.toggleMeetingAction({ meetingPath: item.meetingPath, lineIndex: item.lineIndex }, ctx),
						)
					}
					type="checkbox"
				/>
				<span>
					{item.text}
					{item.owner === undefined ? null : <span className={styles.muted}> · {item.owner}</span>}
				</span>
			</label>
			<ErrorLine text={action.error} />
		</div>
	);
}

// Notes -------------------------------------------------------------------------------------------------------------

function NoteList(props: BodyProps): ReactNode {
	const { t } = useSay();
	const [query, setQuery] = useState("");
	const [category, setCategory] = useState("");
	const notes = useMemo(() => {
		const words = query.toLowerCase().split(/\s+/).filter(Boolean);
		return props.snapshot.notes.filter((note) => {
			if (category !== "" && note.category !== category) return false;
			const hay = `${note.title} ${note.path} ${note.effectiveTags.join(" ")}`.toLowerCase();
			return words.every((word) => hay.includes(word));
		});
	}, [props.snapshot, query, category]);
	return (
		<div className={styles.stack}>
			<div className={styles.filters}>
				<input
					aria-label={t("search")}
					className={styles.input}
					data-vault-search=""
					onChange={(event) => setQuery(event.target.value)}
					placeholder={t("search")}
					type="search"
					value={query}
				/>
				<select
					aria-label={t("allCategories")}
					className={styles.select}
					tabIndex={-1}
					onChange={(event) => setCategory(event.target.value)}
					value={category}
				>
					<option value="">{t("allCategories")}</option>
					{props.snapshot.categoryCounts.map((row) => (
						<option key={row.category} value={row.category}>
							{row.category} ({row.count})
						</option>
					))}
				</select>
			</div>
			{notes.length === 0 ? <div className={styles.note}>{t("noNotes")}</div> : null}
			<ul className={styles.rows}>
				{notes.slice(0, 300).map((note) => (
					<NoteRow {...props} key={note.path} note={note} />
				))}
			</ul>
		</div>
	);
}

function NoteRow(props: BodyProps & { readonly note: VaultNoteSummaryDto }): ReactNode {
	const { t } = useSay();
	const { note } = props;
	const { chat, action } = useChat(props);
	const atCursor = useAtCursor(`note:${note.path}`);
	return (
		<li
			className={styles.row}
			data-col={0}
			data-cursor={atCursor}
			data-item={`note:${note.path}`}
			data-note={note.path}
			data-path={note.path}
			data-title={note.title}
		>
			<button
				className={styles.rowMain}
				tabIndex={-1}
				onClick={() => props.onOpen(noteOf(props.snapshot, note.path, note.title))}
				type="button"
			>
				<span className={styles.rowTitle}>{note.title}</span>
				<span className={styles.path}>{note.path}</span>
			</button>
			<div className={styles.meta}>
				{note.date === undefined ? null : <span className={styles.muted}>{note.date}</span>}
				{note.effectiveTags.slice(0, 6).map((tag) => (
					<span className={styles.tag} key={tag}>
						#{tag}
					</span>
				))}
			</div>
			<button
				className={styles.link}
				data-vault-chat=""
				disabled={action.pending}
				tabIndex={-1}
				onClick={() => chat(note.path)}
				type="button"
			>
				{note.sessionId === undefined ? t("chat") : t("openChat")}
			</button>
			<ErrorLine text={action.error} />
		</li>
	);
}

// Tags --------------------------------------------------------------------------------------------------------------

function TagExplorer(props: BodyProps): ReactNode {
	const { t } = useSay();
	const [tag, setTag] = useState<string | undefined>(undefined);
	const cursor = useContext(Cursor);
	const tagged = useMemo(
		() => (tag === undefined ? [] : props.snapshot.notes.filter((note) => note.effectiveTags.includes(tag))),
		[props.snapshot, tag],
	);
	if (props.snapshot.tagCounts.length === 0) return <div className={styles.note}>{t("noTags")}</div>;
	return (
		<div className={styles.split}>
			<ul className={styles.tagList}>
				{props.snapshot.tagCounts.map((row) => (
					<li
						data-col={0}
						data-cursor={cursor === `tag:${row.tag}` || undefined}
						data-item={`tag:${row.tag}`}
						data-tag-row={row.tag}
						key={row.tag}
					>
						<button
							aria-pressed={row.tag === tag}
							className={styles.tagButton}
							data-tag={row.tag}
							tabIndex={-1}
							onClick={() => setTag(row.tag)}
							type="button"
						>
							<span>#{row.tag}</span>
							<span className={styles.count}>{row.count}</span>
						</button>
					</li>
				))}
			</ul>
			<div className={styles.stack}>
				{tag === undefined ? (
					<div className={styles.note}>{t("pickTag")}</div>
				) : (
					<>
						<div className={styles.columnHead}>{t("tagNotes", tag, tagged.length)}</div>
						<ul className={styles.rows}>
							{tagged.map((note) => (
								<li
									className={styles.row}
									data-col={1}
									data-cursor={cursor === `note:${note.path}` || undefined}
									data-item={`note:${note.path}`}
									data-path={note.path}
									data-title={note.title}
									key={note.path}
								>
									<button
										className={styles.rowMain}
										tabIndex={-1}
										onClick={() => props.onOpen(noteOf(props.snapshot, note.path, note.title))}
										type="button"
									>
										<span className={styles.rowTitle}>{note.title}</span>
										<span className={styles.path}>{note.path}</span>
									</button>
									<div className={styles.meta}>
										{note.tags.includes(tag) ? <span className={styles.badge}>{t("fromTags")}</span> : null}
										{note.orgTags.includes(tag) ? (
											<span className={styles.badge}>{t("fromOrgTags")}</span>
										) : null}
										{note.source === undefined ? null : <span className={styles.path}>{note.source}</span>}
									</div>
									{note.orgSections.length === 0 ? null : (
										<details className={styles.details}>
											<summary>
												{t("sections")} ({note.orgSections.length})
											</summary>
											<ul>
												{note.orgSections.map((section) => (
													<li key={`${section.heading}:${section.line ?? ""}`}>
														{section.heading}
														{section.timestamp === undefined ? null : (
															<span className={styles.muted}> · {section.timestamp}</span>
														)}
														{section.line === undefined ? null : (
															<span className={styles.path}> · L{section.line}</span>
														)}
													</li>
												))}
											</ul>
										</details>
									)}
								</li>
							))}
						</ul>
					</>
				)}
			</div>
		</div>
	);
}

// Chats -------------------------------------------------------------------------------------------------------------

function Chats(props: BodyProps): ReactNode {
	const { t } = useSay();
	if (props.snapshot.sessions.length === 0) return <div className={styles.note}>{t("noChats")}</div>;
	return (
		<ul className={styles.rows}>
			{props.snapshot.sessions.map((record) => (
				<ChatRow
					{...props}
					key={record.notePath}
					notePath={record.notePath}
					title={record.title}
					hasSession={record.sessionId !== undefined}
				/>
			))}
		</ul>
	);
}

function ChatRow(
	props: BodyProps & { readonly notePath: string; readonly title: string; readonly hasSession: boolean },
): ReactNode {
	const { t } = useSay();
	const { chat, action } = useChat(props);
	const unlink = useAction(props.plain);
	const atCursor = useAtCursor(`chat:${props.notePath}`);
	return (
		<li
			className={styles.row}
			data-col={0}
			data-cursor={atCursor}
			data-item={`chat:${props.notePath}`}
			data-path={props.notePath}
			data-title={props.title}
		>
			<button
				className={styles.rowMain}
				tabIndex={-1}
				onClick={() => props.onOpen(noteOf(props.snapshot, props.notePath, props.title))}
				type="button"
			>
				<span className={styles.rowTitle}>{props.title}</span>
				<span className={styles.path}>{props.notePath}</span>
			</button>
			{props.hasSession ? null : <span className={styles.muted}>{t("legacyChat")}</span>}
			<div className={styles.cardActions}>
				<button
					className={styles.link}
					disabled={action.pending}
					onClick={() => chat(props.notePath)}
					tabIndex={-1}
					type="button"
				>
					{props.hasSession ? t("openChat") : t("startChat")}
				</button>
				<button
					className={styles.link}
					disabled={unlink.pending}
					tabIndex={-1}
					onClick={() =>
						void unlink.run((ctx) => props.plain.unlinkNoteConversation({ relativePath: props.notePath }, ctx))
					}
					type="button"
				>
					{t("unlink")}
				</button>
			</div>
			<ErrorLine text={action.error ?? unlink.error} />
		</li>
	);
}

// New note ----------------------------------------------------------------------------------------------------------

const KINDS: readonly { readonly kind: TemplateKind; readonly label: Parameters<Say>[0] }[] = [
	{ kind: "task", label: "kindTask" },
	{ kind: "meeting", label: "kindMeeting" },
	{ kind: "note", label: "kindNote" },
	{ kind: "interview", label: "kindInterview" },
	{ kind: "journal", label: "kindJournal" },
];

function list(text: string): string[] {
	return text
		.split(",")
		.map((part) => part.trim())
		.filter(Boolean);
}

function NewNoteForm({
	plain,
	initialKind,
	onDone,
}: {
	readonly plain: NonNullable<Plain>;
	readonly initialKind: TemplateKind;
	readonly onDone: (note: OpenedNote | undefined) => void;
}): ReactNode {
	const { t } = useSay();
	const action = useAction(plain);
	const [kind, setKind] = useState<TemplateKind>(initialKind);
	const [title, setTitle] = useState("");
	const [tags, setTags] = useState("");
	const [attendees, setAttendees] = useState("");
	const [due, setDue] = useState("");
	const [scheduled, setScheduled] = useState("");
	const [position, setPosition] = useState("");
	const [date, setDate] = useState("");
	const [body, setBody] = useState("");
	const [conflict, setConflict] = useState<string | undefined>(undefined);

	const submit = (overwrite: boolean) => {
		const input: CreateFromTemplateInput = {
			kind,
			...(title.trim() ? { title: title.trim() } : {}),
			...(tags.trim() ? { tags: list(tags) } : {}),
			...(kind === "meeting" && attendees.trim() ? { attendees: list(attendees) } : {}),
			...(kind === "task" && due ? { due } : {}),
			...(kind === "task" && scheduled ? { scheduled } : {}),
			...(kind === "interview" && position.trim() ? { positionId: position.trim() } : {}),
			...(date ? { date } : {}),
			...(body.trim() ? { body } : {}),
			...(overwrite ? { overwrite: true } : {}),
		};
		void action
			.run((ctx) => plain.createFromTemplate(input, ctx))
			.then((result) => {
				if (result.kind !== "done") return;
				if (result.value.status === "conflict") {
					setConflict(result.value.relativePath);
					return;
				}
				onDone({
					relativePath: result.value.relativePath,
					fullPath: result.value.fullPath,
					title: title.trim() || result.value.relativePath,
				});
			});
	};

	return (
		<form
			className={styles.form}
			onSubmit={(event) => {
				event.preventDefault();
				submit(false);
			}}
		>
			<label className={styles.field}>
				<span>{t("kind")}</span>
				<select
					className={styles.select}
					onChange={(event) => {
						setKind(event.target.value as TemplateKind);
						setConflict(undefined);
					}}
					value={kind}
				>
					{KINDS.map((option) => (
						<option key={option.kind} value={option.kind}>
							{t(option.label)}
						</option>
					))}
				</select>
			</label>
			{kind === "journal" ? null : (
				<label className={styles.field}>
					<span>{kind === "interview" ? t("fieldCandidate") : t("fieldTitle")}</span>
					<input
						className={styles.input}
						onChange={(event) => {
							setTitle(event.target.value);
							setConflict(undefined);
						}}
						required
						value={title}
					/>
				</label>
			)}
			{kind === "journal" ? null : (
				<label className={styles.field}>
					<span>{t("fieldTags")}</span>
					<input className={styles.input} onChange={(event) => setTags(event.target.value)} value={tags} />
				</label>
			)}
			{kind === "meeting" ? (
				<label className={styles.field}>
					<span>{t("fieldAttendees")}</span>
					<input
						className={styles.input}
						onChange={(event) => setAttendees(event.target.value)}
						value={attendees}
					/>
				</label>
			) : null}
			{kind === "task" ? (
				<div className={styles.filters}>
					<label className={styles.field}>
						<span>{t("fieldDue")}</span>
						<input
							className={styles.input}
							onChange={(event) => setDue(event.target.value)}
							type="date"
							value={due}
						/>
					</label>
					<label className={styles.field}>
						<span>{t("fieldScheduled")}</span>
						<input
							className={styles.input}
							onChange={(event) => setScheduled(event.target.value)}
							type="date"
							value={scheduled}
						/>
					</label>
				</div>
			) : null}
			{kind === "interview" ? (
				<label className={styles.field}>
					<span>{t("fieldPosition")}</span>
					<input className={styles.input} onChange={(event) => setPosition(event.target.value)} value={position} />
				</label>
			) : null}
			{kind === "meeting" || kind === "interview" || kind === "journal" ? (
				<label className={styles.field}>
					<span>{t("fieldDate")}</span>
					<input
						className={styles.input}
						onChange={(event) => setDate(event.target.value)}
						type="date"
						value={date}
					/>
				</label>
			) : null}
			<label className={styles.field}>
				<span>{t("fieldBody")}</span>
				<textarea
					className={styles.textarea}
					onChange={(event) => setBody(event.target.value)}
					rows={4}
					value={body}
				/>
			</label>
			{conflict === undefined ? null : (
				<div className={styles.problem} role="alert">
					<span>{t("conflict", conflict)}</span>
					<button className={styles.button} disabled={action.pending} onClick={() => submit(true)} type="button">
						{t("overwrite")}
					</button>
				</div>
			)}
			<ErrorLine text={action.error} />
			<div className={styles.formActions}>
				<button className={styles.button} onClick={() => onDone(undefined)} type="button">
					{t("cancel")}
				</button>
				<button className={styles.primary} disabled={action.pending} type="submit">
					{t("create")}
				</button>
			</div>
		</form>
	);
}
