// The Vault plugin's contract: the vault's object on the server (`VaultController`, one per machine, folder and place),
// what it answers (a snapshot of the vault's notes, tasks, meeting actions and tags) and the app's id.
import {
	arr,
	bool,
	int,
	method,
	nullable,
	obj,
	oneOf,
	opt,
	Server,
	SessionId,
	type Static,
	str,
	WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { vaultPlugin } from "./plugin.ts";

/** The Vault app: the vault's dashboard over the whole main area. */
export const VaultApp = vaultPlugin.app("app");

export const TemplateKindSchema = oneOf("task", "meeting", "note", "interview", "journal");
export type TemplateKind = Static<typeof TemplateKindSchema>;

export const TaskStatusDefSchema = obj({
	value: str({ max: 80 }),
	label: str({ max: 80 }),
	color: str({ max: 40 }),
	isCompleted: bool(),
	order: int({ min: 0, max: 100 }),
});

export const TaskPriorityDefSchema = obj({
	value: str({ max: 80 }),
	label: str({ max: 80 }),
	color: str({ max: 40 }),
	weight: int({ min: 0, max: 100 }),
});

export const TaskNotesConfigSchema = obj({
	tasksFolder: str({ max: 120 }),
	taskTag: str({ max: 120 }),
	customStatuses: arr(TaskStatusDefSchema, { max: 20 }),
	customPriorities: arr(TaskPriorityDefSchema, { max: 20 }),
});

export const OrgSectionProvenanceSchema = obj({
	heading: str({ max: 500 }),
	line: opt(int({ min: 0 })),
	timestamp: opt(str({ max: 120 })),
});

export const VaultNoteSummarySchema = obj({
	path: str({ max: 1024 }),
	title: str({ max: 500 }),
	category: str({ max: 120 }),
	type: str({ max: 120 }),
	status: opt(str({ max: 120 })),
	priority: opt(str({ max: 120 })),
	date: opt(str({ max: 64 })),
	dateCreated: opt(str({ max: 64 })),
	due: opt(str({ max: 64 })),
	scheduled: opt(str({ max: 64 })),
	positionId: opt(str({ max: 120 })),
	ranking: opt(str({ max: 120 })),
	source: opt(str({ max: 240 })),
	tags: arr(str({ max: 120 }), { max: 60 }),
	orgTags: arr(str({ max: 120 }), { max: 60 }),
	effectiveTags: arr(str({ max: 120 }), { max: 80 }),
	orgSections: arr(OrgSectionProvenanceSchema, { max: 50 }),
	hasConversation: bool(),
	sessionId: opt(str({ max: 120 })),
	legacyConversationId: opt(int({ min: 0 })),
});
export type VaultNoteSummaryDto = Static<typeof VaultNoteSummarySchema>;

export const VaultTaskItemSchema = obj({
	path: str({ max: 1024 }),
	title: str({ max: 500 }),
	status: str({ max: 120 }),
	statusLabel: str({ max: 120 }),
	isCompleted: bool(),
	needsTriage: bool(),
	priority: str({ max: 120 }),
	priorityLabel: str({ max: 120 }),
	priorityWeight: int({ min: 0, max: 100 }),
	dateCreated: opt(str({ max: 64 })),
	due: opt(str({ max: 64 })),
	scheduled: opt(str({ max: 64 })),
	tags: arr(str({ max: 120 }), { max: 60 }),
});
export type VaultTaskItemDto = Static<typeof VaultTaskItemSchema>;

export const MeetingActionItemSchema = obj({
	meetingPath: str({ max: 1024 }),
	meetingTitle: str({ max: 500 }),
	meetingDate: opt(str({ max: 64 })),
	lineIndex: int({ min: 0 }),
	text: str({ max: 1000 }),
	owner: opt(str({ max: 120 })),
	checked: bool(),
	tags: arr(str({ max: 120 }), { max: 60 }),
});
export type MeetingActionItemDto = Static<typeof MeetingActionItemSchema>;

export const NoteSessionRecordSchema = obj({
	notePath: str({ max: 1024 }),
	sessionId: opt(str({ max: 120 })),
	legacyConversationId: opt(int({ min: 0 })),
	title: str({ max: 300 }),
	createdAt: int({ min: 0 }),
	updatedAt: int({ min: 0 }),
});
export type NoteSessionRecordDto = Static<typeof NoteSessionRecordSchema>;

export const TagCountItemSchema = obj({
	tag: str({ max: 120 }),
	count: int({ min: 0 }),
});

export const CategoryCountItemSchema = obj({
	category: str({ max: 120 }),
	count: int({ min: 0 }),
});

export const VaultSnapshotSchema = obj({
	root: str({ max: 2048 }),
	totalNotes: int({ min: 0 }),
	notes: arr(VaultNoteSummarySchema, { max: 5000 }),
	tasks: arr(VaultTaskItemSchema, { max: 2000 }),
	meetingActions: arr(MeetingActionItemSchema, { max: 2000 }),
	tagCounts: arr(TagCountItemSchema, { max: 2000 }),
	categoryCounts: arr(CategoryCountItemSchema, { max: 200 }),
	sessions: arr(NoteSessionRecordSchema, { max: 2000 }),
	taskConfig: TaskNotesConfigSchema,
	scannedAt: int({ min: 0 }),
});
export type VaultSnapshotDto = Static<typeof VaultSnapshotSchema>;

/** How the vault's scan stands: still reading, read, or failed with its words (a folder that isn't there). */
export const VaultStatusSchema = obj({
	phase: oneOf("loading", "ready", "failed"),
	error: opt(str({ max: 2000 })),
});
export type VaultStatusDto = Static<typeof VaultStatusSchema>;

export const NoteDetailSchema = obj({
	relativePath: str({ max: 1024 }),
	fullPath: str({ max: 2048 }),
	content: str({ max: 1024 * 1024 }),
});
export type NoteDetailDto = Static<typeof NoteDetailSchema>;

export const CreateFromTemplateInputSchema = obj({
	kind: TemplateKindSchema,
	title: opt(str({ max: 300 })),
	status: opt(str({ max: 80 })),
	priority: opt(str({ max: 80 })),
	tags: opt(arr(str({ max: 120 }), { max: 30 })),
	attendees: opt(arr(str({ max: 120 }), { max: 30 })),
	due: opt(str({ max: 64 })),
	scheduled: opt(str({ max: 64 })),
	positionId: opt(str({ max: 120 })),
	date: opt(str({ max: 64 })),
	time: opt(str({ max: 32 })),
	body: opt(str({ max: 20000 })),
	overwrite: opt(bool()),
});
export type CreateFromTemplateInput = Static<typeof CreateFromTemplateInputSchema>;

export const CreateFromTemplateResultSchema = obj({
	status: oneOf("created", "appended", "conflict"),
	relativePath: str({ max: 1024 }),
	fullPath: str({ max: 2048 }),
});
export type CreateFromTemplateResult = Static<typeof CreateFromTemplateResultSchema>;

export const UpdateTaskInputSchema = obj({
	relativePath: str({ max: 1024 }),
	status: opt(str({ max: 80 })),
	priority: opt(str({ max: 80 })),
	due: opt(nullable(str({ max: 64 }))),
	scheduled: opt(nullable(str({ max: 64 }))),
	tags: opt(arr(str({ max: 120 }), { max: 40 })),
});

export const StartNoteConversationInputSchema = obj({
	relativePath: str({ max: 1024 }),
	/** Where the session is made: a place that holds sessions (the app's place, or the session's parent). */
	parent: WorkspaceId,
	prompt: opt(str({ max: 8000 })),
});

export const StartNoteConversationResultSchema = obj({
	session: SessionId,
	fullPath: str({ max: 2048 }),
	relativePath: str({ max: 1024 }),
	created: bool(),
});
export type StartNoteConversationResult = Static<typeof StartNoteConversationResultSchema>;

/**
 * The vault in folder `root` (a full path, or one starting with `~/`) on machine `machine`, as a person with Use on that
 * machine at `workspace` reaches it. `snapshot` is the vault as last read (none before the first read), `status` how
 * the read stands; the server reads it again when its files change. Every write keeps the rest of a note as it is.
 */
export const VaultController = vaultPlugin.remote("controller", {
	version: 1,
	params: { workspace: WorkspaceId, machine: MachineId, root: str({ max: 2048 }) },
	hostAddress: () => Server(),
	admission: obj({}),
	state: {
		snapshot: nullable(VaultSnapshotSchema),
		status: VaultStatusSchema,
	},
	methods: {
		/** Reads the vault again now. */
		refresh: method(obj({})),
		readNote: method(obj({ relativePath: str({ max: 1024 }) }), NoteDetailSchema),
		createFromTemplate: method(CreateFromTemplateInputSchema, CreateFromTemplateResultSchema),
		updateTask: method(UpdateTaskInputSchema),
		toggleMeetingAction: method(obj({ meetingPath: str({ max: 1024 }), lineIndex: int({ min: 0 }) })),
		startNoteConversation: method(StartNoteConversationInputSchema, StartNoteConversationResultSchema),
		unlinkNoteConversation: method(obj({ relativePath: str({ max: 1024 }) })),
		moveNote: method(obj({ oldPath: str({ max: 1024 }), newPath: str({ max: 1024 }) })),
	},
});
