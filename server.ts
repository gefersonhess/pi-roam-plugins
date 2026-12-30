// The Markdown plugin on the server: a Markdown file read and written for a person, as far as they reach the machine
// from the place (`pi.files`' rule: Use anywhere, Read inside the place's folders and read only).
import { type Admission, allow, constant, defineFacet, deny, invalid, uuidv7 } from "@earendil-works/pi-roam/v1";
import { callerOfPrincipal, Things } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections, reachMachine } from "@earendil-works/pi-roam/v1/server/environments";
import { foldersNow, PlaceFoldersOf, placeAccess, reachablePath } from "@earendil-works/pi-roam/v1/server/files";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { MarkdownFile, TEXT_MAX } from "./contract.ts";
import { VimMode } from "./preferences.ts";
import { stampOf } from "./stamp.ts";

export default defineFacet((host, self) => {
	self.contribute(Preferences, [VimMode]);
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
				read: async (_args, ctx) => {
					const { at, real } = await reached(ctx);
					const text = await textOf(at, real, ctx);
					return { text, stamp: stampOf(text), writable: access === "use" };
				},
				write: async ({ text, base }, ctx) => {
					if (access !== "use") throw invalid("args", "markdown: you may read this file, not change it");
					const { at, real } = await reached(ctx);
					const now = await textOf(at, real, ctx);
					const stamp = stampOf(now);
					if (stamp !== base) return { kind: "changed", text: now, stamp } as const;
					if (text === now) return { kind: "saved", stamp } as const;
					// Beside it, then renamed onto it: a reader never sees half a text, a crash leaves the file as it was.
					const slash = real.lastIndexOf("/");
					const folder = slash <= 0 ? "/" : real.slice(0, slash);
					const name = real.slice(slash + 1);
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

/** Use's reach: anywhere on the machine. */
const USE = { kind: "use" } as const;

/** The denial of anyone but a person: agents edit files with their own tools. */
const NOT_A_PERSON: Admission<never> = deny("markdown: files are edited here by people");
