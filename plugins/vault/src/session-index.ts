export interface NoteSessionRecord {
	readonly notePath: string;
	/** Pi Roam SessionId when created or opened in Pi Roam; optional for imported legacy pi-obsidian entries until opened. */
	readonly sessionId?: string;
	/** Legacy pi-obsidian conversationId if imported from `.obsidian/plugins/pi-agent/data.json`. */
	readonly legacyConversationId?: number;
	readonly title: string;
	readonly createdAt: number;
	readonly updatedAt: number;
}

export interface LegacyPiAgentData {
	readonly settings?: {
		readonly nodePath?: string;
		readonly chatPlacement?: "sidebar" | "bottom";
		readonly defaultModel?: string;
	};
	readonly sessions?: readonly {
		readonly conversationId: number;
		readonly notePath: string;
		readonly title: string;
		readonly createdAt: number;
		readonly updatedAt: number;
	}[];
}

export function normalizeVaultRelPath(path: string): string {
	return path.trim().replace(/^\/+/, "");
}

/**
 * Imports `.obsidian/plugins/pi-agent/data.json` into a strict 1:1 NoteSessionRecord list
 * (at most one record per `notePath`, keeping the most recently updated entry for each note and
 * ignoring vault-wide throwaway prompts with `notePath === ""`).
 */
export function importLegacyPiAgentSessions(rawJson: string): {
	readonly chatPlacement: "sidebar" | "bottom";
	readonly records: NoteSessionRecord[];
} {
	try {
		const data = JSON.parse(rawJson) as LegacyPiAgentData;
		const chatPlacement = data.settings?.chatPlacement === "bottom" ? "bottom" : "sidebar";
		const byNote = new Map<string, NoteSessionRecord>();
		const sorted = [...(data.sessions ?? [])].sort((a, b) => b.updatedAt - a.updatedAt);

		for (const item of sorted) {
			const notePath = normalizeVaultRelPath(item.notePath ?? "");
			if (!notePath) continue;
			if (byNote.has(notePath)) continue;
			byNote.set(notePath, {
				notePath,
				legacyConversationId: item.conversationId,
				title: item.title || defaultNoteSessionTitle(notePath),
				createdAt: item.createdAt || Date.now(),
				updatedAt: item.updatedAt || Date.now(),
			});
		}

		return {
			chatPlacement,
			records: [...byNote.values()].sort((a, b) => b.updatedAt - a.updatedAt),
		};
	} catch {
		return { chatPlacement: "bottom", records: [] };
	}
}

export function defaultNoteSessionTitle(notePath: string): string {
	const name = normalizeVaultRelPath(notePath)
		.replace(/\.(md|markdown)$/i, "")
		.split("/")
		.pop();
	return name ? `Note: ${name}` : "Vault note conversation";
}

/**
 * Pure 1:1 Note-to-Session index transformations:
 * - A note is present in the index if and only if a conversation was explicitly started for it.
 * - Each note maps to at most one record (`notePath` is unique).
 * - Renaming a note or folder moves its binding intact.
 */
export function getNoteSession(records: readonly NoteSessionRecord[], notePath: string): NoteSessionRecord | undefined {
	const target = normalizeVaultRelPath(notePath);
	return records.find((r) => normalizeVaultRelPath(r.notePath) === target);
}

export function upsertNoteSession(
	records: readonly NoteSessionRecord[],
	entry: {
		readonly notePath: string;
		readonly sessionId?: string;
		readonly legacyConversationId?: number;
		readonly title?: string;
		readonly now?: number;
	},
): NoteSessionRecord[] {
	const notePath = normalizeVaultRelPath(entry.notePath);
	if (!notePath) return [...records];
	const now = entry.now ?? Date.now();
	const existing = getNoteSession(records, notePath);
	const updated: NoteSessionRecord = {
		notePath,
		...((entry.sessionId ?? existing?.sessionId) ? { sessionId: entry.sessionId ?? existing?.sessionId } : {}),
		...(entry.legacyConversationId !== undefined || existing?.legacyConversationId !== undefined
			? { legacyConversationId: entry.legacyConversationId ?? existing?.legacyConversationId }
			: {}),
		title: entry.title?.trim() || existing?.title || defaultNoteSessionTitle(notePath),
		createdAt: existing?.createdAt ?? now,
		updatedAt: now,
	};
	const rest = records.filter((r) => normalizeVaultRelPath(r.notePath) !== notePath);
	return [updated, ...rest].sort((a, b) => b.updatedAt - a.updatedAt);
}

export function moveNoteInSessionIndex(
	records: readonly NoteSessionRecord[],
	oldPath: string,
	newPath: string,
): NoteSessionRecord[] {
	const from = normalizeVaultRelPath(oldPath);
	const to = normalizeVaultRelPath(newPath);
	if (!from || !to || from === to) return [...records];

	const moved = records.map((record) => {
		const cur = normalizeVaultRelPath(record.notePath);
		if (cur === from) {
			const wasDefault = record.title === defaultNoteSessionTitle(from);
			return {
				...record,
				notePath: to,
				title: wasDefault ? defaultNoteSessionTitle(to) : record.title,
			};
		}
		if (cur.startsWith(`${from}/`)) {
			const nextPath = `${to}${cur.slice(from.length)}`;
			const wasDefault = record.title === defaultNoteSessionTitle(cur);
			return {
				...record,
				notePath: nextPath,
				title: wasDefault ? defaultNoteSessionTitle(nextPath) : record.title,
			};
		}
		return record;
	});

	// Deduplicate if moving onto an existing path
	const seen = new Set<string>();
	const out: NoteSessionRecord[] = [];
	for (const item of moved.sort((a, b) => b.updatedAt - a.updatedAt)) {
		const k = normalizeVaultRelPath(item.notePath);
		if (seen.has(k)) continue;
		seen.add(k);
		out.push(item);
	}
	return out;
}

export function removeNoteSession(records: readonly NoteSessionRecord[], notePath: string): NoteSessionRecord[] {
	const target = normalizeVaultRelPath(notePath);
	return records.filter((r) => normalizeVaultRelPath(r.notePath) !== target);
}
