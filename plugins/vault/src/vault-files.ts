// The vault's files as the server reaches them on a machine: what it reads (every Markdown note in the documented
// folders, TaskNotes' settings, the 1:1 index) and how it writes (a whole file, through a temporary file and a rename).
// `VaultEnv` is the part of a machine's environment it uses, so tests can hand it a folder of their own.
import type { Context } from "@earendil-works/pi-roam/v1";
import { getNoteSession, importLegacyPiAgentSessions, type NoteSessionRecord } from "./session-index.ts";
import { DEFAULT_TASKNOTES_CONFIG, parseTaskNotesConfigJson, type TaskNotesConfig } from "./tasknotes.ts";

type Result<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly error: Error };

/** One entry of a folder, as the machine lists it. */
export interface VaultEntry {
	readonly name: string;
	readonly kind: "file" | "directory" | "symlink";
	readonly size: number;
}

/** What the vault needs of a machine's environment (pi-env's `ExecutionEnv` has all of it). */
export interface VaultEnv {
	readTextFile(path: string, context: Context): Promise<Result<string>>;
	writeFile(path: string, content: string, context: Context): Promise<Result<void>>;
	renameFile(from: string, to: string, context: Context): Promise<Result<void>>;
	listDir(path: string, context: Context): Promise<Result<VaultEntry[]>>;
	exists(path: string, context: Context): Promise<Result<boolean>>;
	createDir(path: string, options: { recursive?: boolean } | undefined, context: Context): Promise<Result<void>>;
}

/** Top-level folders that hold no active notes (AGENTS.md: personal, templates, archive, generated). */
export const SKIPPED_FOLDERS: readonly string[] = [
	"own",
	"templates",
	"archive",
	"source-context",
	"wiki",
	"dashboards",
	"assets",
	"Excalidraw",
	"node_modules",
];

/** Notes bigger than this are left out of the scan. */
const MAX_NOTE_BYTES = 1024 * 1024;
/** At most this many notes are read. */
const MAX_NOTES = 5000;

/** `child` in folder `parent`, with one `/` between. */
export function joinPath(parent: string, child: string): string {
	return `${parent.replace(/\/+$/, "")}/${child.replace(/^\/+/, "")}`;
}

/** The folder a full path is in. */
export function parentOf(path: string): string {
	const at = path.replace(/\/+$/, "").lastIndexOf("/");
	return at <= 0 ? "/" : path.slice(0, at);
}

/** `root` with a leading `~` as the machine's home folder. */
export function expandHome(root: string, home: string): string {
	const trimmed = root.trim().replace(/\/+$/, "");
	if (trimmed === "~") return home;
	if (trimmed.startsWith("~/")) return joinPath(home, trimmed.slice(2));
	return trimmed;
}

function failed(what: string, error: Error): Error {
	return new Error(`${what}: ${error.message}`);
}

/** Every Markdown note below `root` and its text: hidden entries and the skipped top-level folders left out. */
export async function readMarkdownFiles(
	env: VaultEnv,
	root: string,
	context: Context,
): Promise<{ readonly path: string; readonly content: string }[]> {
	const top = await env.listDir(root, context);
	if (!top.ok) throw failed(`vault: ${root} can't be read`, top.error);

	const found: string[] = [];
	const walk = async (folder: string, relative: string, entries: readonly VaultEntry[]): Promise<void> => {
		for (const entry of entries) {
			if (found.length >= MAX_NOTES) return;
			if (entry.name.startsWith(".")) continue;
			const rel = relative === "" ? entry.name : `${relative}/${entry.name}`;
			if (entry.kind === "directory") {
				if (relative === "" && SKIPPED_FOLDERS.includes(entry.name)) continue;
				const full = joinPath(folder, entry.name);
				const listed = await env.listDir(full, context);
				if (listed.ok) await walk(full, rel, listed.value);
			} else if (entry.kind === "file" && /\.(md|markdown)$/i.test(entry.name) && entry.size <= MAX_NOTE_BYTES) {
				found.push(rel);
			}
		}
	};
	await walk(root, "", top.value);

	const out: { path: string; content: string }[] = [];
	// A few reads at a time: a remote machine answers each over its connection.
	for (let i = 0; i < found.length; i += 16) {
		const batch = found.slice(i, i + 16);
		const texts = await Promise.all(batch.map((rel) => env.readTextFile(joinPath(root, rel), context)));
		texts.forEach((text, j) => {
			const rel = batch[j];
			if (text.ok && rel !== undefined) out.push({ path: rel, content: text.value });
		});
	}
	return out;
}

/** TaskNotes' statuses and priorities from `.obsidian/plugins/tasknotes/data.json`, else its defaults. */
export async function readTaskNotesConfig(env: VaultEnv, root: string, context: Context): Promise<TaskNotesConfig> {
	const text = await env.readTextFile(joinPath(root, ".obsidian/plugins/tasknotes/data.json"), context);
	return text.ok ? parseTaskNotesConfigJson(text.value) : DEFAULT_TASKNOTES_CONFIG;
}

/** Where the 1:1 index lives in the vault. */
export function sessionIndexPath(root: string): string {
	return joinPath(root, ".obsidian/pi-roam-sessions.json");
}

/**
 * The 1:1 index: Pi Roam's own records, with the pi-obsidian plugin's (`.obsidian/plugins/pi-agent/data.json`) for
 * notes Pi Roam has none for yet, newest first.
 */
export async function readSessionRecords(env: VaultEnv, root: string, context: Context): Promise<NoteSessionRecord[]> {
	const legacyText = await env.readTextFile(joinPath(root, ".obsidian/plugins/pi-agent/data.json"), context);
	const legacy = legacyText.ok ? importLegacyPiAgentSessions(legacyText.value).records : [];

	const ownText = await env.readTextFile(sessionIndexPath(root), context);
	if (!ownText.ok) return legacy;
	let saved: NoteSessionRecord[] = [];
	try {
		const raw = JSON.parse(ownText.value) as { readonly sessions?: unknown };
		saved = Array.isArray(raw.sessions) ? (raw.sessions as NoteSessionRecord[]).filter(isRecord) : [];
	} catch {
		return legacy;
	}
	const merged = [...saved];
	for (const record of legacy) if (!getNoteSession(merged, record.notePath)) merged.push(record);
	return merged.sort((a, b) => b.updatedAt - a.updatedAt);
}

function isRecord(value: unknown): value is NoteSessionRecord {
	if (typeof value !== "object" || value === null) return false;
	const row = value as Record<string, unknown>;
	return (
		typeof row.notePath === "string" &&
		typeof row.title === "string" &&
		typeof row.createdAt === "number" &&
		typeof row.updatedAt === "number"
	);
}

/** Writes the 1:1 index. */
export async function writeSessionRecords(
	env: VaultEnv,
	root: string,
	records: readonly NoteSessionRecord[],
	context: Context,
): Promise<void> {
	await writeTextAtomically(
		env,
		sessionIndexPath(root),
		`${JSON.stringify({ version: 1, sessions: records }, null, "\t")}\n`,
		context,
	);
}

/** Writes `content` to `path` whole: a temporary file beside it, renamed over it; its folder made first. */
export async function writeTextAtomically(
	env: VaultEnv,
	path: string,
	content: string,
	context: Context,
): Promise<void> {
	const folder = parentOf(path);
	const made = await env.createDir(folder, { recursive: true }, context);
	if (!made.ok) throw failed(`vault: ${folder} can't be made`, made.error);
	const temporary = `${path}.vault-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}.tmp`;
	const written = await env.writeFile(temporary, content, context);
	if (!written.ok) throw failed(`vault: ${path} can't be written`, written.error);
	const renamed = await env.renameFile(temporary, path, context);
	if (!renamed.ok) throw failed(`vault: ${path} can't be written`, renamed.error);
}

/** The text of `path`, or why it can't be read. */
export async function readText(env: VaultEnv, path: string, context: Context): Promise<string> {
	const text = await env.readTextFile(path, context);
	if (!text.ok) throw failed(`vault: ${path} can't be read`, text.error);
	return text.value;
}
