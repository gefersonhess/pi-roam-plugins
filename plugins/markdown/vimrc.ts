// A vimrc for the editor, as Obsidian's Vimrc Support (Vim Motions) reads one: `let mapleader`, `set` options, the map
// commands, `unmap`, and `exmap <name> <action>`. Read into what the editor applies (`vim-setup.ts`); every line it
// can't take is kept with why, so the settings say what was left out.

/** The modes a map applies in: Vim's contexts (`normal`, `visual`, `insert`), or all three. */
export type MapMode = "normal" | "visual" | "insert" | "all";

/** One mapping: its keys (the leader already put in), what they do, and whether that is mapped again. */
export type Mapping = {
	readonly mode: MapMode;
	readonly keys: string;
	readonly to: string;
	readonly again: boolean;
};

/** What an ex command made with `exmap` does: an Obsidian command id, or one of the editor's own. */
export type ExAction =
	| { readonly kind: "obsidian"; readonly command: string }
	| { readonly kind: "editor"; readonly action: string }
	| { readonly kind: "pi"; readonly command: string };

/** The options the editor knows. */
export type Options = {
	readonly number: boolean;
	readonly relativenumber: boolean;
	readonly cursorline: boolean;
	readonly scrolloff: number;
	/** Yanks go to the system clipboard too (`clipboard=unnamed` or `unnamedplus`). */
	readonly clipboard: boolean;
};

/** A vimrc read. */
export type Vimrc = {
	readonly leader: string;
	readonly options: Options;
	readonly maps: readonly Mapping[];
	readonly unmaps: readonly { readonly mode: MapMode; readonly keys: string }[];
	readonly exmaps: readonly { readonly name: string; readonly action: ExAction }[];
	/** Lines left out, by line number (from 1), with why. */
	readonly skipped: readonly { readonly line: number; readonly text: string; readonly why: string }[];
};

/** No options set. */
export const NO_OPTIONS: Options = {
	number: false,
	relativenumber: false,
	cursorline: false,
	scrolloff: 0,
	clipboard: false,
};

/** The map commands and what each maps: its mode and whether its keys are mapped again. */
const MAPS: Readonly<Record<string, { readonly mode: MapMode; readonly again: boolean }>> = {
	map: { mode: "all", again: true },
	nmap: { mode: "normal", again: true },
	vmap: { mode: "visual", again: true },
	xmap: { mode: "visual", again: true },
	imap: { mode: "insert", again: true },
	noremap: { mode: "all", again: false },
	nnoremap: { mode: "normal", again: false },
	vnoremap: { mode: "visual", again: false },
	xnoremap: { mode: "visual", again: false },
	inoremap: { mode: "insert", again: false },
};

/** The unmap commands and their modes. */
const UNMAPS: Readonly<Record<string, MapMode>> = {
	unmap: "all",
	nunmap: "normal",
	vunmap: "visual",
	xunmap: "visual",
	iunmap: "insert",
};

/** Options that only mean something in Obsidian: read and left out without a word. */
const QUIET_OPTIONS = new Set(["whichkey", "workspacenav", "workspacenavviewtypes", "tabstop", "shiftwidth"]);

/** Commands that act outside the editor (Vim Motions' global maps): the Vim plugin's keys, not the editor's. */
const ELSEWHERE = new Set(["gmap", "gnmap", "gwhichkeygroup", "whichkeygroup", "obcommand"]);

/** `text` read as a vimrc (see the file's head). */
export function readVimrc(text: string): Vimrc {
	let leader = "\\";
	const options: { -readonly [K in keyof Options]: Options[K] } = { ...NO_OPTIONS };
	const maps: Mapping[] = [];
	const unmaps: { mode: MapMode; keys: string }[] = [];
	const exmaps: { name: string; action: ExAction }[] = [];
	const skipped: { line: number; text: string; why: string }[] = [];
	const lines = text.split("\n");
	for (let i = 0; i < lines.length; i++) {
		const line = (lines[i] ?? "").trim();
		if (line === "" || line.startsWith('"')) continue;
		const skip = (why: string) => skipped.push({ line: i + 1, text: line, why });
		const [command = "", ...rest] = line.split(/\s+/);
		const args = rest.join(" ");
		if (command === "let") {
			const leaderSet = /^mapleader\s*=\s*(["'])(.*)\1$/.exec(args);
			if (leaderSet === null) skip("only `let mapleader` is read");
			else leader = leaderSet[2] === " " ? "<Space>" : (leaderSet[2] ?? "\\");
			continue;
		}
		if (command === "set") {
			for (const option of rest) {
				const [name = "", value] = option.split("=");
				if (QUIET_OPTIONS.has(name)) continue;
				if (name === "number" || name === "nu") options.number = true;
				else if (name === "nonumber" || name === "nonu") options.number = false;
				else if (name === "relativenumber" || name === "rnu") options.relativenumber = true;
				else if (name === "norelativenumber" || name === "nornu") options.relativenumber = false;
				else if (name === "cursorline" || name === "cul") options.cursorline = true;
				else if (name === "nocursorline" || name === "nocul") options.cursorline = false;
				else if ((name === "scrolloff" || name === "so") && value !== undefined && /^\d+$/.test(value))
					options.scrolloff = Number(value);
				else if (name === "clipboard" && value !== undefined)
					options.clipboard = value.split(",").some((each) => each === "unnamed" || each === "unnamedplus");
				else skip(`the editor has no option \`${name}\``);
			}
			continue;
		}
		const mapped = MAPS[command];
		if (mapped !== undefined) {
			const [keys, ...to] = rest;
			if (keys === undefined || to.length === 0) {
				skip("a map needs its keys and what they do");
				continue;
			}
			maps.push({ ...mapped, keys: withLeader(keys, leader), to: withLeader(to.join(" "), leader) });
			continue;
		}
		const unmapped = UNMAPS[command];
		if (unmapped !== undefined) {
			if (rest[0] === undefined) skip("unmap needs the keys");
			else unmaps.push({ mode: unmapped, keys: withLeader(rest[0], leader) });
			continue;
		}
		if (command === "exmap") {
			const [name, kind, ...more] = rest;
			const target = more.join(" ");
			if (name === undefined || !/^[A-Za-z_][\w]*$/.test(name))
				skip("an exmap needs a name of letters, digits and _");
			else if (kind === "obcommand" && target !== "")
				exmaps.push({ name, action: { kind: "obsidian", command: target } });
			else if (kind === "editor" && target !== "") exmaps.push({ name, action: { kind: "editor", action: target } });
			else if (kind === "pi" && target !== "") exmaps.push({ name, action: { kind: "pi", command: target } });
			else skip("an exmap runs `obcommand <id>`, `editor <action>` or `pi <command>`");
			continue;
		}
		if (ELSEWHERE.has(command)) {
			skip("for outside the editor: Pi's Vim plugin takes those keys");
			continue;
		}
		skip(`\`${command}\` isn't read here`);
	}
	return { leader, options, maps, unmaps, exmaps, skipped };
}

/** `keys` with `<leader>` (any case) as the leader. */
function withLeader(keys: string, leader: string): string {
	return keys.replace(/<leader>/gi, leader);
}
