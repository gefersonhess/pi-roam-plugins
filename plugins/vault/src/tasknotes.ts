import { effectiveTagsOf, isExcludedWorkPath, parseNoteMetadata } from "./frontmatter.ts";

export interface TaskStatusDef {
	readonly value: string;
	readonly label: string;
	readonly color: string;
	readonly isCompleted: boolean;
	readonly order: number;
}

export interface TaskPriorityDef {
	readonly value: string;
	readonly label: string;
	readonly color: string;
	readonly weight: number;
}

export interface TaskNotesConfig {
	readonly tasksFolder: string;
	readonly taskTag: string;
	readonly customStatuses: readonly TaskStatusDef[];
	readonly customPriorities: readonly TaskPriorityDef[];
}

export const DEFAULT_TASKNOTES_CONFIG: TaskNotesConfig = {
	tasksFolder: "tasks",
	taskTag: "task",
	customStatuses: [
		{ value: "open", label: "TODO", color: "#f38ba8", isCompleted: false, order: 0 },
		{ value: "in-progress", label: "IN-PROGRESS", color: "#fab387", isCompleted: false, order: 1 },
		{ value: "waiting", label: "WAITING", color: "#f9e2af", isCompleted: false, order: 2 },
		{ value: "blocked", label: "BLOCKED", color: "#cba6f7", isCompleted: false, order: 3 },
		{ value: "done", label: "DONE", color: "#a6e3a1", isCompleted: true, order: 4 },
		{ value: "cancelled", label: "CANCELLED", color: "#a6adc8", isCompleted: true, order: 5 },
	],
	customPriorities: [
		{ value: "high", label: "High", color: "#f38ba8", weight: 3 },
		{ value: "medium", label: "Medium", color: "#f9e2af", weight: 2 },
		{ value: "low", label: "Low", color: "#89b4fa", weight: 1 },
		{ value: "none", label: "None", color: "#a6adc8", weight: 0 },
	],
};

export interface VaultTaskItem {
	readonly path: string;
	readonly title: string;
	readonly status: string;
	readonly statusLabel: string;
	readonly isCompleted: boolean;
	/** True when `status` is missing or not in `customStatuses` (e.g. `draft` or `""`) per AGENTS.md. */
	readonly needsTriage: boolean;
	readonly priority: string;
	readonly priorityLabel: string;
	readonly priorityWeight: number;
	readonly dateCreated?: string;
	readonly due?: string;
	readonly scheduled?: string;
	readonly tags: readonly string[];
}

export function parseTaskNotesConfigJson(rawJson: string): TaskNotesConfig {
	try {
		const parsed = JSON.parse(rawJson) as Partial<TaskNotesConfig>;
		return {
			tasksFolder: typeof parsed.tasksFolder === "string" && parsed.tasksFolder ? parsed.tasksFolder : "tasks",
			taskTag: typeof parsed.taskTag === "string" && parsed.taskTag ? parsed.taskTag : "task",
			customStatuses:
				Array.isArray(parsed.customStatuses) && parsed.customStatuses.length > 0
					? parsed.customStatuses
					: DEFAULT_TASKNOTES_CONFIG.customStatuses,
			customPriorities:
				Array.isArray(parsed.customPriorities) && parsed.customPriorities.length > 0
					? parsed.customPriorities
					: DEFAULT_TASKNOTES_CONFIG.customPriorities,
		};
	} catch {
		return DEFAULT_TASKNOTES_CONFIG;
	}
}

/**
 * Parses a Markdown file into a `VaultTaskItem` if it lives in `tasks/` (or carries `type: task`)
 * and is not in an excluded folder (`own/`, `templates/`, `archive/`, `#own`).
 */
export function parseTaskItem(
	relPath: string,
	content: string,
	config: TaskNotesConfig = DEFAULT_TASKNOTES_CONFIG,
): VaultTaskItem | undefined {
	const normalized = relPath.replace(/^\/+/, "");
	const meta = parseNoteMetadata(normalized, content);
	if (isExcludedWorkPath(normalized, meta)) return undefined;

	const inTasksFolder = normalized.startsWith(`${config.tasksFolder}/`);
	if (!inTasksFolder && meta.type !== "task") return undefined;

	const rawStatus = (meta.status ?? "").trim();
	const statusDef = config.customStatuses.find((s) => s.value === rawStatus);
	const needsTriage = statusDef === undefined;

	const rawPriority = (meta.priority ?? "none").trim().toLowerCase() || "none";
	const priorityDef = config.customPriorities.find((p) => p.value === rawPriority);

	const tags = effectiveTagsOf(meta).filter((t) => t !== config.taskTag);

	return {
		path: normalized,
		title: meta.title,
		status: rawStatus,
		statusLabel: statusDef ? statusDef.label : rawStatus ? `Triage: ${rawStatus}` : "Triage: empty",
		isCompleted: statusDef?.isCompleted ?? false,
		needsTriage,
		priority: priorityDef ? priorityDef.value : "none",
		priorityLabel: priorityDef ? priorityDef.label : "None",
		priorityWeight: priorityDef ? priorityDef.weight : 0,
		...(meta.dateCreated ? { dateCreated: meta.dateCreated } : {}),
		...(meta.due ? { due: meta.due } : {}),
		...(meta.scheduled ? { scheduled: meta.scheduled } : {}),
		tags,
	};
}

/**
 * Sorts tasks for the Priority Queue and Matrix:
 * 1. Triage / Active tasks before completed (`done` / `cancelled`)
 * 2. Higher priority weight first (`high` -> `medium` -> `low` -> `none`)
 * 3. Newer `dateCreated` first, then path alphabetically
 */
export function sortTasksByPriority(tasks: readonly VaultTaskItem[]): VaultTaskItem[] {
	return [...tasks].sort((a, b) => {
		if (a.isCompleted !== b.isCompleted) return a.isCompleted ? 1 : -1;
		if (a.needsTriage !== b.needsTriage) return a.needsTriage ? -1 : 1;
		if (b.priorityWeight !== a.priorityWeight) return b.priorityWeight - a.priorityWeight;
		const dateA = a.dateCreated ?? "";
		const dateB = b.dateCreated ?? "";
		if (dateA !== dateB) return dateB.localeCompare(dateA);
		return a.path.localeCompare(b.path);
	});
}
