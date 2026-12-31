import {
	effectiveTagsOf,
	extractMeetingActionItems,
	inferCategoryFromPath,
	isExcludedWorkPath,
	type MeetingActionItem,
	type OrgSectionProvenance,
	parseNoteMetadata,
} from "./frontmatter.ts";
import { getNoteSession, type NoteSessionRecord } from "./session-index.ts";
import {
	DEFAULT_TASKNOTES_CONFIG,
	parseTaskItem,
	sortTasksByPriority,
	type TaskNotesConfig,
	type VaultTaskItem,
} from "./tasknotes.ts";

export interface VaultNoteSummary {
	readonly path: string;
	readonly title: string;
	readonly category: string;
	readonly type: string;
	readonly status?: string;
	readonly priority?: string;
	readonly date?: string;
	readonly dateCreated?: string;
	readonly due?: string;
	readonly scheduled?: string;
	readonly positionId?: string;
	readonly ranking?: string;
	readonly source?: string;
	readonly tags: readonly string[];
	readonly orgTags: readonly string[];
	readonly effectiveTags: readonly string[];
	readonly orgSections: readonly OrgSectionProvenance[];
	readonly hasConversation: boolean;
	readonly sessionId?: string;
	readonly legacyConversationId?: number;
}

export interface TagCountItem {
	readonly tag: string;
	readonly count: number;
}

export interface CategoryCountItem {
	readonly category: string;
	readonly count: number;
}

export interface VaultSnapshot {
	readonly root: string;
	readonly totalNotes: number;
	readonly notes: readonly VaultNoteSummary[];
	readonly tasks: readonly VaultTaskItem[];
	readonly meetingActions: readonly MeetingActionItem[];
	readonly tagCounts: readonly TagCountItem[];
	readonly categoryCounts: readonly CategoryCountItem[];
	readonly sessions: readonly NoteSessionRecord[];
	readonly taskConfig: TaskNotesConfig;
}

/**
 * Builds a complete `VaultSnapshot` from raw `(relativePath, content)` pairs, TaskNotes config,
 * and the 1:1 Note-to-Session index, enforcing `AGENTS.md` exclusion rules (`own/`, `#own`, `templates/`, etc.).
 */
export function buildVaultSnapshot(input: {
	readonly root: string;
	readonly files: readonly { readonly path: string; readonly content: string }[];
	readonly taskConfig?: TaskNotesConfig;
	readonly sessions?: readonly NoteSessionRecord[];
}): VaultSnapshot {
	const taskConfig = input.taskConfig ?? DEFAULT_TASKNOTES_CONFIG;
	const sessions = input.sessions ?? [];

	const notes: VaultNoteSummary[] = [];
	const rawTasks: VaultTaskItem[] = [];
	const meetingActions: MeetingActionItem[] = [];
	const tagMap = new Map<string, number>();
	const catMap = new Map<string, number>();

	for (const file of input.files) {
		const relPath = file.path.replace(/^\/+/, "");
		if (!/\.(md|markdown)$/i.test(relPath)) continue;

		const meta = parseNoteMetadata(relPath, file.content);
		if (isExcludedWorkPath(relPath, meta)) continue;

		const category = relPath.includes("/") ? (relPath.split("/")[0] ?? "root") : inferCategoryFromPath(relPath);
		catMap.set(category, (catMap.get(category) ?? 0) + 1);

		const effTags = effectiveTagsOf(meta);
		for (const tag of effTags) {
			tagMap.set(tag, (tagMap.get(tag) ?? 0) + 1);
		}

		const sessionRec = getNoteSession(sessions, relPath);
		notes.push({
			path: relPath,
			title: meta.title,
			category,
			type: meta.type,
			...(meta.status !== undefined ? { status: meta.status } : {}),
			...(meta.priority !== undefined ? { priority: meta.priority } : {}),
			...(meta.date !== undefined ? { date: meta.date } : {}),
			...(meta.dateCreated !== undefined ? { dateCreated: meta.dateCreated } : {}),
			...(meta.due !== undefined ? { due: meta.due } : {}),
			...(meta.scheduled !== undefined ? { scheduled: meta.scheduled } : {}),
			...(meta.positionId !== undefined ? { positionId: meta.positionId } : {}),
			...(meta.ranking !== undefined ? { ranking: meta.ranking } : {}),
			...(meta.source !== undefined ? { source: meta.source } : {}),
			tags: meta.tags,
			orgTags: meta.orgTags,
			effectiveTags: effTags,
			orgSections: meta.orgSections,
			hasConversation: sessionRec !== undefined,
			...(sessionRec?.sessionId ? { sessionId: sessionRec.sessionId } : {}),
			...(sessionRec?.legacyConversationId !== undefined
				? { legacyConversationId: sessionRec.legacyConversationId }
				: {}),
		});

		const taskItem = parseTaskItem(relPath, file.content, taskConfig);
		if (taskItem) {
			rawTasks.push(taskItem);
		}

		if (category === "meetings" || meta.type === "meeting") {
			const actions = extractMeetingActionItems(relPath, file.content);
			for (const act of actions) {
				if (!act.checked) meetingActions.push(act);
			}
		}
	}

	const tagCounts: TagCountItem[] = [...tagMap.entries()]
		.map(([tag, count]) => ({ tag, count }))
		.sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));

	const categoryCounts: CategoryCountItem[] = [...catMap.entries()]
		.map(([category, count]) => ({ category, count }))
		.sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));

	return {
		root: input.root,
		totalNotes: notes.length,
		notes: notes.sort((a, b) => a.path.localeCompare(b.path)),
		tasks: sortTasksByPriority(rawTasks),
		meetingActions,
		tagCounts,
		categoryCounts,
		sessions,
		taskConfig,
	};
}
