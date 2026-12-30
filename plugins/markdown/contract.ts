// The Markdown plugin's contract: a Markdown file on a machine as a person reads and writes it from a place (a session
// whose File pane shows it). The file is the text: nothing of it is kept in Pi.
import {
	arr,
	bool,
	lit,
	method,
	obj,
	oneOf,
	Server,
	str,
	TypedPath,
	union,
	WorkspaceId,
	whileFollowed,
} from "@earendil-works/pi-roam/v1";
import { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { markdownPlugin } from "./plugin.ts";

/** The largest text the editor reads or writes, in UTF-16 code units: the File pane's own text limit (1 MiB). */
export const TEXT_MAX = 1024 * 1024;

/** A file's text. */
const Text = str({ max: TEXT_MAX });

/** What a file's text was when it was read or written: a fingerprint of its text, never shown to people. */
const Stamp = str({ max: 64 });

/** What a link names: the file found (its full path), or none. */
export const Located = union([obj({ kind: lit("found"), path: str({ max: 4096 }) }), obj({ kind: lit("missing") })]);

/** The notes a link can name: the vault's root (the folder they are named from) and their paths below it, at most 5000. */
export const Notes = obj({ root: str({ max: 4096 }), notes: arr(str({ max: 4096 }), { max: 5000 }) });

/** What a write answers: written (the new stamp), or refused because the file changed since `base` (its text now). */
export const Written = union([
	obj({ kind: lit("saved"), stamp: Stamp }),
	obj({ kind: lit("changed"), text: Text, stamp: Stamp }),
]);

/**
 * The Markdown file at `path` on `machine`, as a person reaches it from `workspace`: one with Use on the machine there
 * reads and writes it anywhere; one with Read alone reads it inside the place's folders and never writes (`pi.files`'
 * rule).
 */
export const MarkdownFile = markdownPlugin.remote("file", {
	version: 1,
	params: { workspace: WorkspaceId, machine: MachineId, path: TypedPath },
	hostAddress: () => Server(),
	// The caller's access to the machine at the place: `read` reads only, `use` also writes.
	admission: obj({ access: oneOf("use", "read") }),
	state: {
		/**
		 * The file's stamp now, while a page follows it: its machine watches it, so a change made outside shows at once.
		 * Empty while it can't be read. The page reads the file again when it differs from the stamp it has.
		 */
		stamp: whileFollowed(Stamp),
	},
	methods: {
		/** The file's text now, with its stamp, and whether the caller may write it (Use on the machine). */
		read: method(obj({}), obj({ text: Text, stamp: Stamp, writable: bool() })),
		/**
		 * Writes `text` over the file, through a file beside it renamed onto it, unless the file changed since `base`
		 * (a stamp `read` or `write` answered): then nothing is written and the answer carries its text now.
		 */
		write: method(obj({ text: Text, base: Stamp }), Written),
		/**
		 * The file a link in this one names (`[[name]]`, `[text](path)`), as Obsidian finds it: beside this file, from the
		 * vault's root (the nearest folder above with `.obsidian`), else the one note of that name in the vault. Use only.
		 */
		locate: method(obj({ link: str({ max: 1000 }) }), Located),
		/** The vault's notes (its Markdown files), for a link to one: below the vault's root, else this file's folder. */
		notes: method(obj({}), Notes),
	},
});
