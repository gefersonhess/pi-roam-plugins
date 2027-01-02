// The Markdown plugin on the server: a Markdown file read and written for a person, as far as they reach the machine
// from the place (`pi.files`' rule: Use anywhere, Read inside the place's folders and read only).
import {
	type Admission,
	allow,
	type Context,
	constant,
	defineFacet,
	deny,
	invalid,
	uuidv7,
} from "@earendil-works/pi-roam/v1";
import { callerOfPrincipal, Things } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections, type MachineHost, reachMachine } from "@earendil-works/pi-roam/v1/server/environments";
import { foldersNow, PlaceFoldersOf, placeAccess, reachablePath } from "@earendil-works/pi-roam/v1/server/files";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { MarkdownFile, TEXT_MAX } from "./contract.ts";
import { followStamp } from "./file-watch.ts";
import {
	FocusMode,
	FoldOnOpen,
	JustifyText,
	LocalLeader,
	OpenIn,
	ProseChecks,
	Typewriter,
	VimMode,
	VimRc,
	ZenWhere,
} from "./preferences.ts";
import { stampOf } from "./stamp.ts";

export default defineFacet((host, self) => {
	self.contribute(Preferences, [
		VimMode,
		VimRc,
		LocalLeader,
		FoldOnOpen,
		JustifyText,
		OpenIn,
		Typewriter,
		FocusMode,
		ZenWhere,
		ProseChecks,
	]);
	host.serve(
		MarkdownFile,
		({ workspace, machine, path }, _principal, { access }, own) => {
			const things = own.get(Things, {});
			const keep = own.registry(MachineConnections);
			// For Read, the place's folders: read at each use, so a change of them takes effect at the next call.
			const place = access === "read" ? own.get(PlaceFoldersOf, { workspace, machine }) : undefined;
			const reached = async (ctx: Parameters<typeof reachMachine>[4]) => {
				const reach =
					place === undefined ? USE : ({ kind: "read", folders: await foldersNow(place, ctx) } as const);
				const at = await reachMachine(things, keep.value, workspace, machine, ctx);
				if (at === undefined) throw invalid("args", `markdown: machine ${machine} can't be reached`);
				// Links followed, then checked: for Read only in the place's folders, for Use anywhere.
				const real = await reachablePath(at, reach, workspace, path, ctx);
				return { at, real };
			};
			const textOf = async (
				at: Awaited<ReturnType<typeof reached>>["at"],
				real: string,
				ctx: Parameters<typeof reachMachine>[4],
			) => {
				const text = await at.env.readTextFile(real, ctx);
				if (!text.ok) throw invalid("args", `markdown: ${path}: ${text.error.message}`);
				if (text.value.length > TEXT_MAX) throw invalid("args", `markdown: ${path} is too large to edit here`);
				return text.value;
			};
			return {
				// Reached anew at each read: for Read, a file that left the place's folders reads as unread.
				stamp: own.follow((observer, ctx) =>
					followStamp(
						{
							reach: async (context) => {
								const { at, real } = await reached(context);
								return { env: at.env, at, real };
							},
							stampOf: async ({ at, real }, context) => stampOf(await textOf(at, real, context)),
						},
						observer,
						ctx,
					),
				),
				read: async (_args, ctx) => {
					const { at, real } = await reached(ctx);
					const text = await textOf(at, real, ctx);
					return { text, stamp: stampOf(text), writable: access === "use" };
				},
				notes: async (_args, ctx) => {
					if (access !== "use") return { root: "", notes: [] };
					const { at, real } = await reached(ctx);
					const root = (await vaultOf(at, parentOf(real), ctx)) ?? parentOf(real);
					if (at.env.listFiles === undefined) return { root, notes: [] };
					const listed = await at.env.listFiles(root, { hidden: false, exclude: ["node_modules"] }, ctx);
					if (!listed.ok) return { root, notes: [] };
					const notes = listed.value.entries
						.filter((entry) => entry.kind === "file" && /\.(md|markdown)$/i.test(entry.path))
						.map((entry) => entry.path)
						.slice(0, 5000);
					return { root, notes };
				},
				locate: async ({ link }, ctx) => {
					if (access !== "use") return MISSING;
					const { at, real } = await reached(ctx);
					const exists = async (candidate: string) => {
						const info = await at.env.fileInfo(candidate, ctx);
						return info.ok && info.value.kind === "file";
					};
					const named = link.endsWith(".md") || /\.[a-z0-9]+$/i.test(link) ? [link] : [`${link}.md`, link];
					const folder = parentOf(real);
					// Beside this file, then each folder above it up to the vault's root (the first with `.obsidian`).
					let root: string | undefined;
					for (
						let dir: string | undefined = folder;
						dir !== undefined;
						dir = dir === "/" ? undefined : parentOf(dir)
					) {
						for (const name of named) {
							const candidate = name.startsWith("/") ? name : `${dir === "/" ? "" : dir}/${name}`;
							if (await exists(candidate)) return { kind: "found", path: candidate } as const;
						}
						const vault = await at.env.fileInfo(`${dir === "/" ? "" : dir}/.obsidian`, ctx);
						if (vault.ok && vault.value.kind === "directory") {
							root = dir;
							break;
						}
					}
					// Obsidian's short links: the one note of that name anywhere in the vault.
					if (root === undefined || at.env.listFiles === undefined) return MISSING;
					const listed = await at.env.listFiles(root, { hidden: false, exclude: ["node_modules"] }, ctx);
					if (!listed.ok) return MISSING;
					const found = listed.value.entries.find(
						(entry) => entry.kind === "file" && named.some((name) => `/${entry.path}`.endsWith(`/${name}`)),
					);
					return found === undefined ? MISSING : ({ kind: "found", path: `${root}/${found.path}` } as const);
				},
				write: async ({ text, base }, ctx) => {
					if (access !== "use") throw invalid("args", "markdown: you may read this file, not change it");
					const { at, real } = await reached(ctx);
					const now = await textOf(at, real, ctx);
					const stamp = stampOf(now);
					if (stamp !== base) return { kind: "changed", text: now, stamp } as const;
					if (text === now) return { kind: "saved", stamp } as const;
					// Beside it, then renamed onto it: a reader never sees half a text, a crash leaves the file as it was.
					const folder = parentOf(real);
					const name = real.slice(real.lastIndexOf("/") + 1);
					const temp = `${folder}/.${name}.pi-markdown-${uuidv7()}`;
					const wrote = await at.env.writeFile(temp, text, ctx);
					if (!wrote.ok) throw invalid("args", `markdown: ${path}: ${wrote.error.message}`);
					const renamed = await at.env.renameFile(temp, real, ctx);
					if (!renamed.ok) {
						await at.env.remove(temp, { force: true }, ctx);
						throw invalid("args", `markdown: ${path}: ${renamed.error.message}`);
					}
					return { kind: "saved", stamp: stampOf(text) } as const;
				},
			};
		},
		{
			// The caller's access to the machine at the place, from its ticks there alone.
			admit: (params, principal, own) => {
				const caller = callerOfPrincipal(principal);
				if (caller.kind !== "person") return constant(NOT_A_PERSON);
				return own.derive([placeAccess(params, caller, own)], ([access]) =>
					access.kind === "none"
						? deny(access.denial.text, access.denial.message)
						: allow({ access: access.kind }),
				);
			},
		},
	);
});

/** The vault `folder` is in: the nearest folder at or above it holding `.obsidian`, if any. */
async function vaultOf(at: MachineHost, folder: string, ctx: Context): Promise<string | undefined> {
	for (let dir: string | undefined = folder; dir !== undefined; dir = dir === "/" ? undefined : parentOf(dir)) {
		const info = await at.env.fileInfo(`${dir === "/" ? "" : dir}/.obsidian`, ctx);
		if (info.ok && info.value.kind === "directory") return dir;
	}
	return undefined;
}

/** No file found for a link. */
const MISSING = { kind: "missing" } as const;

/** The folder `path` is in. */
function parentOf(path: string): string {
	const slash = path.lastIndexOf("/");
	return slash <= 0 ? "/" : path.slice(0, slash);
}

/** Use's reach: anywhere on the machine. */
const USE = { kind: "use" } as const;

/** The denial of anyone but a person: agents edit files with their own tools. */
const NOT_A_PERSON: Admission<never> = deny("markdown: files are edited here by people");
