// Zero-dependency legacy TOML & `node:sqlite` (`DatabaseSync`) helpers.
// Used by `gefersonhess.zane` (`zane.toml` / `~/.zane/state.db`) and
// `gefersonhess.mene` (`mene.toml` / `~/.mene/*.db`).

import { existsSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";

/** Expands leading `~` or `~/` using `os.homedir()`. */
export function expandHome(inputPath: string): string {
	if (inputPath === "~") return homedir();
	if (inputPath.startsWith("~/")) return join(homedir(), inputPath.slice(2));
	return inputPath;
}

/** Strips an unquoted `# ...` TOML comment from a single line. */
export function stripTomlComment(line: string): string {
	let inQuote: '"' | "'" | null = null;
	for (let i = 0; i < line.length; i += 1) {
		const ch = line[i];
		if (inQuote === null) {
			if (ch === '"' || ch === "'") inQuote = ch;
			else if (ch === "#") return line.slice(0, i);
		} else if (ch === inQuote && line[i - 1] !== "\\") {
			inQuote = null;
		}
	}
	return line;
}

/** Unquotes a single TOML string literal (`"..."` or `'...'`). */
export function parseTomlString(raw: string): string {
	const trimmed = raw.trim();
	if ((trimmed.startsWith('"') && trimmed.endsWith('"')) || (trimmed.startsWith("'") && trimmed.endsWith("'"))) {
		return trimmed.slice(1, -1);
	}
	return trimmed;
}

/** Parses a single-line TOML string array (`["a", "b"]`). */
export function parseTomlStringArray(raw: string): string[] {
	const inner = raw.trim().replace(/^\[/, "").replace(/\]$/, "").trim();
	if (!inner) return [];
	return inner
		.split(",")
		.map((s) => parseTomlString(s))
		.filter((s) => s.length > 0);
}

/** Parses a TOML boolean literal (`true` / `false`), returning `undefined` if not a boolean. */
export function parseTomlBool(raw: string): boolean | undefined {
	const t = raw.trim().toLowerCase();
	if (t === "true") return true;
	if (t === "false") return false;
	return undefined;
}

/** Parses a duration string like `"10m"`, `"6h"`, `"30s"`, `"1d"` into clamped minutes `[1, 1440]`. */
export function parseIntervalMinutes(raw: string | undefined, fallback: number): number {
	if (!raw) return fallback;
	const match = /^(\d+)\s*([smhd])$/i.exec(raw.trim());
	if (!match) return fallback;
	const value = Number(match[1]);
	const unit = match[2]?.toLowerCase();
	if (!Number.isFinite(value) || value <= 0) return fallback;
	if (unit === "s") return Math.max(1, Math.round(value / 60));
	if (unit === "m") return Math.min(1440, value);
	if (unit === "h") return Math.min(1440, value * 60);
	if (unit === "d") return 1440;
	return fallback;
}

export interface ParsedTomlDocument {
	readonly tables: Readonly<Record<string, Readonly<Record<string, string>>>>;
	readonly arrayTables: Readonly<Record<string, readonly Readonly<Record<string, string>>[]>>;
}

/**
 * Lightweight, zero-dependency TOML parser covering `[section]` and `[[array.of.tables]]`
 * with single-line key=value entries and multi-line `[ ... ]` arrays (such as `mene.toml` and `zane.toml`).
 */
export function parseTomlDocument(content: string): ParsedTomlDocument {
	const tables: Record<string, Record<string, string>> = {};
	const arrayTables: Record<string, Record<string, string>[]> = {};
	let currentTarget: Record<string, string> = {};
	tables[""] = currentTarget;

	const lines = content.split("\n");
	for (let i = 0; i < lines.length; i += 1) {
		const line = stripTomlComment(lines[i] ?? "").trim();
		if (!line) continue;

		if (line.startsWith("[[") && line.endsWith("]]")) {
			const name = line.slice(2, -2).trim();
			const list = arrayTables[name] ?? [];
			const next: Record<string, string> = {};
			list.push(next);
			arrayTables[name] = list;
			currentTarget = next;
			continue;
		}
		if (line.startsWith("[") && line.endsWith("]")) {
			const name = line.slice(1, -1).trim();
			const next = tables[name] ?? {};
			tables[name] = next;
			currentTarget = next;
			continue;
		}

		const eq = line.indexOf("=");
		if (eq === -1) continue;
		const key = line.slice(0, eq).trim();
		let val = line.slice(eq + 1).trim();

		// Join multi-line bracketed arrays like `repos = [\n  "a",\n  "b",\n]`
		while (val.startsWith("[") && !val.endsWith("]") && i + 1 < lines.length) {
			i += 1;
			const cont = stripTomlComment(lines[i] ?? "").trim();
			if (cont) val = `${val} ${cont}`;
		}
		if (key) currentTarget[key] = val;
	}

	return { tables, arrayTables };
}

/**
 * Opens an existing SQLite database read-only using Node 26's built-in `node:sqlite`,
 * executes `fn(db)`, and always closes the handle. Returns `null` if the file does not exist.
 */
export function withReadOnlySqlite<T>(dbPath: string, fn: (db: DatabaseSync) => T): T | null {
	const resolved = expandHome(dbPath);
	if (!existsSync(resolved)) return null;
	const db = new DatabaseSync(resolved, { readOnly: true });
	try {
		return fn(db);
	} finally {
		db.close();
	}
}
