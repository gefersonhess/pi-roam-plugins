export interface OrgSectionProvenance {
	readonly heading: string;
	readonly line?: number;
	readonly timestamp?: string;
}

export interface ParsedNoteMetadata {
	readonly title: string;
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
	readonly migrationNotes?: string;
	readonly tags: readonly string[];
	readonly orgTags: readonly string[];
	readonly attendees: readonly string[];
	readonly orgSections: readonly OrgSectionProvenance[];
	readonly hasFrontmatter: boolean;
	readonly body: string;
}

export interface MeetingActionItem {
	readonly meetingPath: string;
	readonly meetingTitle: string;
	readonly meetingDate?: string;
	readonly lineIndex: number;
	readonly text: string;
	readonly owner?: string;
	readonly checked: boolean;
	readonly tags: readonly string[];
}

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/;

function unquoteYamlScalar(raw: string): string {
	const trimmed = raw.trim();
	if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
		return trimmed.slice(1, -1).replace(/\\"/g, '"').replace(/\\\\/g, "\\");
	}
	return trimmed;
}

function parseFlowOrCsvList(raw: string): string[] {
	const trimmed = raw.trim();
	if (!trimmed) return [];
	if (trimmed.startsWith("[") && trimmed.endsWith("]")) {
		const inner = trimmed.slice(1, -1).trim();
		if (!inner) return [];
		return inner
			.split(",")
			.map((s) => unquoteYamlScalar(s).replace(/^#/, "").trim())
			.filter(Boolean);
	}
	return trimmed
		.split(",")
		.map((s) => unquoteYamlScalar(s).replace(/^#/, "").trim())
		.filter(Boolean);
}

/**
 * Lightweight zero-dependency parser for Obsidian / TaskNotes YAML frontmatter.
 * Supports scalar strings, inline flow arrays `[a, b]`, block sequences `  - item`,
 * and JSON-encodedinline arrays like `org_sections: [{...}]`.
 */
function parseFrontmatterBlock(yamlRaw: string): Record<string, unknown> {
	const result: Record<string, unknown> = {};
	const lines = yamlRaw.split(/\r?\n/);
	let currentListKey: string | undefined;
	let currentList: string[] = [];

	const flushList = () => {
		if (currentListKey !== undefined) {
			result[currentListKey] = currentList;
			currentListKey = undefined;
			currentList = [];
		}
	};

	for (const line of lines) {
		if (!line.trim() || line.trim().startsWith("#")) continue;
		const listMatch = /^\s+-\s+(.*)$/.exec(line);
		if (listMatch && currentListKey !== undefined) {
			const item = unquoteYamlScalar(listMatch[1] ?? "")
				.replace(/^#/, "")
				.trim();
			if (item) currentList.push(item);
			continue;
		}

		flushList();
		const kvMatch = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
		if (!kvMatch) continue;
		const key = kvMatch[1] ?? "";
		const rawVal = (kvMatch[2] ?? "").trim();

		if (rawVal === "") {
			currentListKey = key;
			currentList = [];
			result[key] = "";
			continue;
		}

		if (key === "org_sections" && rawVal.startsWith("[")) {
			try {
				result[key] = JSON.parse(rawVal);
				continue;
			} catch {
				// Fall through
			}
		}

		if (
			(key === "tags" || key === "org_tags" || key === "attendees" || key === "aliases") &&
			rawVal.startsWith("[")
		) {
			result[key] = parseFlowOrCsvList(rawVal);
			continue;
		}

		result[key] = unquoteYamlScalar(rawVal);
	}
	flushList();
	return result;
}

function asString(val: unknown): string | undefined {
	if (typeof val === "string") return val.trim();
	if (typeof val === "number" || typeof val === "boolean") return String(val);
	return undefined;
}

function asStringArray(val: unknown): string[] {
	if (Array.isArray(val)) {
		return val
			.map((item) => asString(item))
			.filter((item): item is string => item !== undefined && item.length > 0)
			.map((item) => item.replace(/^#/, ""));
	}
	if (typeof val === "string") {
		return parseFlowOrCsvList(val);
	}
	return [];
}

function fallbackTitleFromPath(relPath: string, body: string): string {
	const headingMatch = /^#\s+(.+)$/m.exec(body);
	if (headingMatch?.[1]) return headingMatch[1].trim();
	const base = relPath.split("/").pop() ?? relPath;
	return base.replace(/\.(md|markdown)$/i, "");
}

/**
 * Parses a Markdown note's YAML frontmatter and body while preserving Org-mode migration provenance
 * (`source`, `org_tags`, `org_sections`, `migration_notes`).
 */
export function parseNoteMetadata(relPath: string, content: string): ParsedNoteMetadata {
	const match = FRONTMATTER_RE.exec(content);
	if (!match) {
		return {
			title: fallbackTitleFromPath(relPath, content),
			type: inferCategoryFromPath(relPath),
			tags: [],
			orgTags: [],
			attendees: [],
			orgSections: [],
			hasFrontmatter: false,
			body: content,
		};
	}

	const yamlRaw = match[1] ?? "";
	const body = content.slice(match[0].length);
	const data = parseFrontmatterBlock(yamlRaw);

	const title = asString(data.title) || fallbackTitleFromPath(relPath, body);
	const type = asString(data.type) || inferCategoryFromPath(relPath);
	const status = data.status !== undefined ? (asString(data.status) ?? "") : undefined;
	const priority = asString(data.priority);
	const date = asString(data.date);
	const dateCreated = asString(data.dateCreated);
	const due = asString(data.due);
	const scheduled = asString(data.scheduled);
	const positionId = asString(data.position_id);
	const ranking = asString(data.ranking);
	const source = asString(data.source);
	const migrationNotes = asString(data.migration_notes);
	const tags = asStringArray(data.tags);
	const orgTags = asStringArray(data.org_tags);
	const attendees = asStringArray(data.attendees);

	const orgSections: OrgSectionProvenance[] = [];
	if (Array.isArray(data.org_sections)) {
		for (const raw of data.org_sections) {
			if (raw !== null && typeof raw === "object") {
				const rec = raw as Record<string, unknown>;
				const heading = asString(rec.heading);
				if (heading) {
					orgSections.push({
						heading,
						...(typeof rec.line === "number" ? { line: rec.line } : {}),
						...(asString(rec.timestamp) ? { timestamp: asString(rec.timestamp) } : {}),
					});
				}
			}
		}
	}

	return {
		title,
		type,
		...(status !== undefined ? { status } : {}),
		...(priority !== undefined ? { priority } : {}),
		...(date !== undefined ? { date } : {}),
		...(dateCreated !== undefined ? { dateCreated } : {}),
		...(due !== undefined ? { due } : {}),
		...(scheduled !== undefined ? { scheduled } : {}),
		...(positionId !== undefined ? { positionId } : {}),
		...(ranking !== undefined ? { ranking } : {}),
		...(source !== undefined ? { source } : {}),
		...(migrationNotes !== undefined ? { migrationNotes } : {}),
		tags,
		orgTags,
		attendees,
		orgSections,
		hasFrontmatter: true,
		body,
	};
}

export function inferCategoryFromPath(relPath: string): string {
	const first = relPath.split("/")[0] ?? "";
	if (first === "tasks") return "task";
	if (first === "meetings") return "meeting";
	if (first === "interviews") return "interview";
	if (first === "journal") return "journal";
	if (first === "ldp") return "ldp";
	if (first === "notes") return "note";
	return "note";
}

export function effectiveTagsOf(meta: Pick<ParsedNoteMetadata, "tags" | "orgTags">): string[] {
	const seen = new Set<string>();
	const out: string[] = [];
	for (const tag of [...meta.tags, ...meta.orgTags]) {
		const clean = tag.trim().replace(/^#/, "");
		if (!clean || seen.has(clean)) continue;
		seen.add(clean);
		out.push(clean);
	}
	return out;
}

export function isExcludedWorkPath(relPath: string, meta?: Pick<ParsedNoteMetadata, "tags" | "orgTags">): boolean {
	const normalized = relPath.replace(/^\/+/, "");
	const top = normalized.split("/")[0] ?? "";
	if (
		top === "own" ||
		top === "templates" ||
		top === "archive" ||
		top === "source-context" ||
		top === "wiki" ||
		top === "dashboards" ||
		top === "assets" ||
		top === "Excalidraw" ||
		top.startsWith(".")
	) {
		return true;
	}
	if (meta) {
		const allTags = effectiveTagsOf(meta).map((t) => t.toLowerCase());
		if (allTags.includes("own")) return true;
	}
	return false;
}

export interface FrontmatterPatch {
	readonly status?: string;
	readonly priority?: string;
	readonly due?: string | null;
	readonly scheduled?: string | null;
	readonly tags?: readonly string[];
}

function setOrRemoveYamlKey(lines: string[], key: string, valueLine: string | null): string[] {
	const out: string[] = [];
	let found = false;
	let skippingBlockList = false;

	for (const line of lines) {
		if (skippingBlockList) {
			if (/^\s+-\s+/.test(line)) continue;
			skippingBlockList = false;
		}
		const kvMatch = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
		if (kvMatch && kvMatch[1] === key) {
			found = true;
			if ((kvMatch[2] ?? "").trim() === "") {
				skippingBlockList = true;
			}
			if (valueLine !== null) {
				out.push(`${key}: ${valueLine}`);
			}
			continue;
		}
		out.push(line);
	}

	if (!found && valueLine !== null) {
		out.push(`${key}: ${valueLine}`);
	}
	return out;
}

/**
 * Surgically updates only the patched frontmatter keys while leaving every other YAML line
 * (`source`, `org_tags`, `org_sections`, quotes, comments) and the Markdown body byte-for-byte intact.
 */
export function updateFrontmatterFields(content: string, patch: FrontmatterPatch): string {
	const match = FRONTMATTER_RE.exec(content);
	let lines: string[] = [];
	let body = content;

	if (match) {
		lines = (match[1] ?? "").split(/\r?\n/);
		body = content.slice(match[0].length);
	}

	if (patch.status !== undefined) {
		lines = setOrRemoveYamlYamlScalar(lines, "status", patch.status);
	}
	if (patch.priority !== undefined) {
		lines = setOrRemoveYamlYamlScalar(lines, "priority", patch.priority);
	}
	if (patch.due !== undefined) {
		const v = patch.due === null || patch.due.trim() === "" ? null : `"${patch.due.trim()}"`;
		lines = setOrRemoveYamlKey(lines, "due", v);
	}
	if (patch.scheduled !== undefined) {
		const v = patch.scheduled === null || patch.scheduled.trim() === "" ? null : `"${patch.scheduled.trim()}"`;
		lines = setOrRemoveYamlKey(lines, "scheduled", v);
	}
	if (patch.tags !== undefined) {
		const clean = patch.tags.map((t) => t.trim().replace(/^#/, "")).filter(Boolean);
		lines = setOrRemoveYamlKey(lines, "tags", `[${clean.join(", ")}]`);
	}

	return `---\n${lines.join("\n")}\n---\n${body}`;
}

function setOrRemoveYamlYamlScalar(lines: string[], key: string, value: string): string[] {
	return setOrRemoveYamlKey(lines, key, value.trim());
}

/**
 * Extracts `- [ ]` and `- [x]` action items under `## Action Items` sections in meeting notes,
 * skipping code fences per AGENTS.md.
 */
export function extractMeetingActionItems(relPath: string, content: string): MeetingActionItem[] {
	const meta = parseNoteMetadata(relPath, content);
	if (isExcludedWorkPath(relPath, meta)) return [];

	const lines = content.split(/\r?\n/);
	let inFrontmatter = false;
	let inFence = false;
	let inActionItems = false;
	const items: MeetingActionItem[] = [];
	const tags = effectiveTagsOf(meta).filter((t) => t !== "meeting");

	for (let i = 0; i < lines.length; i++) {
		const line = lines[i] ?? "";
		if (i === 0 && line.trim() === "---") {
			inFrontmatter = true;
			continue;
		}
		if (inFrontmatter) {
			if (line.trim() === "---") inFrontmatter = false;
			continue;
		}
		if (/^```|^~~~/.test(line.trim())) {
			inFence = !inFence;
			continue;
		}
		if (inFence) continue;

		const headingMatch = /^(#{1,6})\s+(.+)$/.exec(line);
		if (headingMatch) {
			const headingText = (headingMatch[2] ?? "").trim().toLowerCase();
			inActionItems = headingText === "action items" || headingText.startsWith("action items ");
			continue;
		}

		if (!inActionItems) continue;
		const checkboxMatch = /^\s*[-*]\s+\[([ xX/hb])\]\s+(.+)$/.exec(line);
		if (!checkboxMatch) continue;
		const stateChar = (checkboxMatch[1] ?? " ").toLowerCase();
		const checked = stateChar === "x";
		const rawText = (checkboxMatch[2] ?? "").trim();
		const ownerMatch =
			/^(?:\*\*)?\[([^\]]+)\](?:\*\*)?\s*(.*)$/.exec(rawText) ?? /^\(([^)]+)\)\s*(.*)$/.exec(rawText);
		const owner = ownerMatch?.[1]?.trim();
		const text = ownerMatch?.[2]?.trim() || rawText;

		items.push({
			meetingPath: relPath,
			meetingTitle: meta.title,
			...(meta.date ? { meetingDate: meta.date } : {}),
			lineIndex: i,
			text,
			...(owner ? { owner } : {}),
			checked,
			tags,
		});
	}

	return items;
}

/**
 * Toggles a checkbox at `lineIndex` (0-based) in a Markdown document.
 */
export function toggleMarkdownCheckboxAtLine(content: string, lineIndex: number): string {
	const lines = content.split(/\r?\n/);
	if (lineIndex < 0 || lineIndex >= lines.length) return content;
	const line = lines[lineIndex] ?? "";
	lines[lineIndex] = line.replace(
		/^(\s*[-*]\s+\[)([ xX/hb])(\]\s+)/,
		(_m, pre: string, state: string, post: string) => `${pre}${state.toLowerCase() === "x" ? " " : "x"}${post}`,
	);
	return lines.join("\n");
}
