export type VaultTemplateKind = "task" | "meeting" | "note" | "interview" | "journal";

export interface TemplateRenderInput {
	readonly kind: VaultTemplateKind;
	readonly title?: string;
	readonly status?: string;
	readonly priority?: string;
	readonly tags?: readonly string[];
	readonly attendees?: readonly string[];
	readonly due?: string;
	readonly scheduled?: string;
	readonly positionId?: string;
	/** ISO date `YYYY-MM-DD`; defaults to today. */
	readonly date?: string;
	/** Time `HH:mm`; defaults to current time. */
	readonly time?: string;
	/** Optional initial body or journal log entry. */
	readonly body?: string;
}

export interface RenderedTemplateNote {
	readonly relativePath: string;
	readonly content: string;
	readonly title: string;
	readonly kind: VaultTemplateKind;
}

export function slugifyTitle(title: string): string {
	return title
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, "-")
		.replace(/^-+|-+$/g, "");
}

export function formatIsoDate(now: Date = new Date()): string {
	const y = String(now.getFullYear());
	const m = String(now.getMonth() + 1).padStart(2, "0");
	const d = String(now.getDate()).padStart(2, "0");
	return `${y}-${m}-${d}`;
}

export function formatTimeHm(now: Date = new Date()): string {
	const hh = String(now.getHours()).padStart(2, "0");
	const mm = String(now.getMinutes()).padStart(2, "0");
	return `${hh}:${mm}`;
}

function cleanTagsList(raw: readonly string[] | undefined): string[] {
	if (!raw) return [];
	const seen = new Set<string>();
	const out: string[] = [];
	for (const item of raw) {
		for (const part of item.split(",")) {
			const clean = part.trim().replace(/^#/, "");
			if (!clean || seen.has(clean)) continue;
			seen.add(clean);
			out.push(clean);
		}
	}
	return out;
}

function cleanStringList(raw: readonly string[] | undefined): string[] {
	if (!raw) return [];
	const out: string[] = [];
	for (const item of raw) {
		for (const part of item.split(",")) {
			const clean = part.trim();
			if (clean) out.push(clean);
		}
	}
	return out;
}

function escapeYamlDoubleQuoted(text: string): string {
	return text.replace(/\\/g, "\\\\").replace(/"/g, '\\"');
}

/**
 * Renders a note from one of the vault's 5 templates (`templates/task.md`, `meeting.md`,
 * `note.md`, `interview.md`, `journal.md` + `.obsidian/daily-notes.json`).
 */
export function renderVaultTemplate(input: TemplateRenderInput, now: Date = new Date()): RenderedTemplateNote {
	const today = (input.date ?? "").trim() || formatIsoDate(now);
	const time = (input.time ?? "").trim() || formatTimeHm(now);
	const rawTitle = (input.title ?? "").trim();

	switch (input.kind) {
		case "journal": {
			const [year = "2026", month = "01"] = today.split("-");
			const relativePath = `journal/${year}/${month}/${today}.md`;
			const entryBody = (input.body ?? "").trim();
			const content = [
				"---",
				`title: "${today}"`,
				"type: journal",
				`date: "${today}"`,
				"tags: []",
				"---",
				"",
				`# ${today}`,
				"",
				`## ${time}`,
				"",
				entryBody,
				"",
			].join("\n");
			return { relativePath, content, title: today, kind: "journal" };
		}

		case "task": {
			const title = rawTitle || "Untitled task";
			const slug = slugifyTitle(title) || "untitled-task";
			const relativePath = `tasks/${slug}.md`;
			const status = (input.status ?? "open").trim() || "open";
			const priority = (input.priority ?? "none").trim() || "none";
			const topicTags = cleanTagsList(input.tags).filter((t) => t !== "task");
			const allTags = ["task", ...topicTags];
			const due = (input.due ?? "").trim();
			const scheduled = (input.scheduled ?? "").trim();
			const extraBody = (input.body ?? "").trim();

			const lines = [
				"---",
				`title: "${escapeYamlDoubleQuoted(title)}"`,
				"type: task",
				`status: ${status}`,
				`priority: ${priority}`,
				`dateCreated: "${today}"`,
				...(due ? [`due: "${escapeYamlDoubleQuoted(due)}"`] : []),
				...(scheduled ? [`scheduled: "${escapeYamlDoubleQuoted(scheduled)}"`] : []),
				`tags: [${allTags.join(", ")}]`,
				"---",
				"",
				`# ${title}`,
				"",
				...(extraBody ? [extraBody, ""] : [""]),
			];
			return { relativePath, content: lines.join("\n"), title, kind: "task" };
		}

		case "meeting": {
			const title = rawTitle || "Untitled meeting";
			const slug = slugifyTitle(title) || "untitled-meeting";
			const relativePath = `meetings/${today}-${slug}.md`;
			const tags = cleanTagsList(input.tags).filter((t) => t !== "meeting");
			const attendees = cleanStringList(input.attendees);
			const extraBody = (input.body ?? "").trim();

			const lines = [
				"---",
				`title: "${escapeYamlDoubleQuoted(title)}"`,
				"type: meeting",
				`date: "${today}"`,
				`tags: [${tags.join(", ")}]`,
				`attendees: [${attendees.join(", ")}]`,
				"---",
				"",
				`# ${title}`,
				"",
				"## Key Points",
				"",
				extraBody,
				"",
				"## Decisions",
				"",
				"## Action Items",
				"",
			];
			return { relativePath, content: lines.join("\n"), title, kind: "meeting" };
		}

		case "interview": {
			const title = rawTitle || "Candidate";
			const slug = slugifyTitle(title) || "candidate";
			const relativePath = `interviews/${today}-${slug}.md`;
			const positionId = (input.positionId ?? "").trim();
			const tags = cleanTagsList(input.tags);
			const extraBody = (input.body ?? "").trim();

			const lines = [
				"---",
				`title: "${escapeYamlDoubleQuoted(title)}"`,
				"type: interview",
				`date: "${today}"`,
				`position_id: "${escapeYamlDoubleQuoted(positionId)}"`,
				`tags: [${tags.join(", ")}]`,
				"---",
				"",
				`# ${title}`,
				"",
				"## Background",
				"",
				extraBody,
				"",
				"## Questions Answered",
				"",
				"## Technical Assessment",
				"",
				"## Avaliação",
				"",
			];
			return { relativePath, content: lines.join("\n"), title, kind: "interview" };
		}

		case "note": {
			const title = rawTitle || "Untitled note";
			const slug = slugifyTitle(title) || "untitled-note";
			const relativePath = `notes/${slug}.md`;
			const tags = cleanTagsList(input.tags);
			const extraBody = (input.body ?? "").trim();

			const lines = [
				"---",
				`title: "${escapeYamlDoubleQuoted(title)}"`,
				"type: note",
				`tags: [${tags.join(", ")}]`,
				"---",
				"",
				`# ${title}`,
				"",
				...(extraBody ? [extraBody, ""] : [""]),
			];
			return { relativePath, content: lines.join("\n"), title, kind: "note" };
		}
	}
}

/**
 * Appends a timestamped `## HH:mm` entry to an existing daily journal file while preserving all
 * existing metadata and entries.
 */
export function appendJournalTimestampEntry(existingContent: string, timeHm: string, entryText?: string): string {
	const trimmed = existingContent.trimEnd();
	const bodyLine = (entryText ?? "").trim();
	const section = bodyLine ? `## ${timeHm}\n\n${bodyLine}\n` : `## ${timeHm}\n\n`;
	return `${trimmed}\n\n${section}`;
}
