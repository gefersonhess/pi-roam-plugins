// The Vault plugin on the server: the vault's object (`VaultController`), one per machine, folder and place. It reads
// the vault through the machine's environment (so a vault on another machine works the same), keeps the snapshot as
// its state, reads it again when the files change, and does every write the dashboard asks for, keeping the rest of a
// note as it is (AGENTS.md: never delete, reorder or overwrite without asking).
import {
	allow,
	type Context,
	type Ctx,
	constant,
	defineFacet,
	deny,
	invalid,
	type PiRoamPrincipal,
	type SessionId,
	sessionOf,
	uuidv7,
	type WorkspaceId,
} from "@earendil-works/pi-roam/v1";
import { callerOfPrincipal, makeWorkspace, ServerRuntime, Things } from "@earendil-works/pi-roam/v1/server";
import { MachineConnections, reachMachine } from "@earendil-works/pi-roam/v1/server/environments";
import { placeAccess } from "@earendil-works/pi-roam/v1/server/files";
import { Preferences } from "@earendil-works/pi-roam/v1/server/preferences";
import { SessionControl, SessionWorkspace } from "@earendil-works/pi-roam/v1/sessions";
import {
	type CreateFromTemplateResult,
	type StartNoteConversationResult,
	VaultController,
	type VaultSnapshotDto,
	type VaultStatusDto,
} from "./contract.ts";
import { vaultPlugin } from "./plugin.ts";
import { LocalLeader, VaultMachine, VaultRootPath } from "./preferences.ts";
import { toggleMarkdownCheckboxAtLine, updateFrontmatterFields } from "./src/frontmatter.ts";
import {
	defaultNoteSessionTitle,
	getNoteSession,
	moveNoteInSessionIndex,
	normalizeVaultRelPath,
	removeNoteSession,
	upsertNoteSession,
} from "./src/session-index.ts";
import { appendJournalTimestampEntry, formatTimeHm, renderVaultTemplate } from "./src/templates.ts";
import {
	expandHome,
	joinPath,
	parentOf,
	readMarkdownFiles,
	readSessionRecords,
	readTaskNotesConfig,
	readText,
	SKIPPED_FOLDERS,
	type VaultEnv,
	writeSessionRecords,
	writeTextAtomically,
} from "./src/vault-files.ts";
import { buildVaultSnapshot } from "./src/vault-scanner.ts";

/** How long the server waits after a change on disk before it reads the vault again: a save touches several files. */
const RESCAN_DELAY_MS = 400;

/** A path inside the vault, as the dashboard names it: relative, without `..`. */
function vaultRelative(path: string): string {
	const rel = normalizeVaultRelPath(path);
	if (rel === "" || rel.split("/").some((name) => name === ".." || name === "." || name === "")) {
		throw invalid("args", `vault: '${path}' is no note in the vault`);
	}
	return rel;
}

/** The snapshot as its schema has it: plain arrays, nothing shared with the scanner's values. */
function snapshotDto(snapshot: ReturnType<typeof buildVaultSnapshot>, scannedAt: number): VaultSnapshotDto {
	return {
		root: snapshot.root,
		totalNotes: snapshot.totalNotes,
		notes: snapshot.notes.slice(0, 5000).map((note) => ({
			...note,
			tags: [...note.tags],
			orgTags: [...note.orgTags],
			effectiveTags: [...note.effectiveTags],
			orgSections: note.orgSections.map((section) => ({ ...section })),
		})),
		tasks: snapshot.tasks.slice(0, 2000).map((task) => ({ ...task, tags: [...task.tags] })),
		meetingActions: snapshot.meetingActions.slice(0, 2000).map((action) => ({ ...action, tags: [...action.tags] })),
		tagCounts: snapshot.tagCounts.slice(0, 2000).map((row) => ({ ...row })),
		categoryCounts: snapshot.categoryCounts.slice(0, 200).map((row) => ({ ...row })),
		sessions: snapshot.sessions.slice(0, 2000).map((record) => ({ ...record })),
		taskConfig: {
			tasksFolder: snapshot.taskConfig.tasksFolder,
			taskTag: snapshot.taskConfig.taskTag,
			customStatuses: snapshot.taskConfig.customStatuses.map((status) => ({ ...status })),
			customPriorities: snapshot.taskConfig.customPriorities.map((priority) => ({ ...priority })),
		},
		scannedAt,
	};
}

export default defineFacet((host, self) => {
	self.contribute(Preferences, [VaultRootPath, VaultMachine, LocalLeader]);

	host.serve(
		VaultController,
		({ workspace, machine, root }, principal, _admission, own) => {
			const things = own.get(Things, {});
			const keep = own.registry(MachineConnections);
			const runtime = own.registry(ServerRuntime);
			const snapshot = own.writable<VaultSnapshotDto | null>(null);
			const status = own.writable<VaultStatusDto>({ phase: "loading" });
			let alive = true;

			/** The machine's environment and the vault's full path on it, reached anew for each use. */
			const reach = async (context: Context): Promise<{ readonly env: VaultEnv; readonly root: string }> => {
				const at = await reachMachine(things, keep.value, workspace, machine, context);
				if (at === undefined) throw invalid("args", `vault: machine ${machine} can't be reached`);
				return { env: at.env as unknown as VaultEnv, root: expandHome(root, at.home) };
			};

			// One scan at a time; a change while one runs asks for one more after it.
			let running: Promise<void> | undefined;
			let again = false;
			const scanOnce = async (context: Context): Promise<void> => {
				try {
					const { env, root: full } = await reach(context);
					const [files, taskConfig, sessions] = await Promise.all([
						readMarkdownFiles(env, full, context),
						readTaskNotesConfig(env, full, context),
						readSessionRecords(env, full, context),
					]);
					const built = buildVaultSnapshot({ root: full, files, taskConfig, sessions });
					if (!alive) return;
					snapshot.set(snapshotDto(built, Date.now()));
					status.set({ phase: "ready" });
				} catch (error) {
					if (!alive) return;
					status.set({ phase: "failed", error: error instanceof Error ? error.message : String(error) });
				}
			};
			const scan = (context: Context): Promise<void> => {
				if (running !== undefined) {
					again = true;
					return running;
				}
				running = (async () => {
					do {
						again = false;
						await scanOnce(context);
					} while (again && alive);
				})().finally(() => {
					running = undefined;
				});
				return running;
			};

			// While the object lives: a first read, then a watch on the folder that reads it again after each change.
			own.open(
				async (context) => {
					const held: { stop?: (context: Context) => Promise<void>; timer?: ReturnType<typeof setTimeout> } = {};
					void (async () => {
						await scan(context);
						try {
							const at = await reachMachine(things, keep.value, workspace, machine, context);
							if (at === undefined || !alive) return;
							const full = expandHome(root, at.home);
							const watched = await at.env.watch(
								[{ path: full, recursive: true, exclude: { hidden: true, names: [...SKIPPED_FOLDERS] } }],
								() => {
									if (!alive) return;
									if (held.timer !== undefined) clearTimeout(held.timer);
									held.timer = setTimeout(() => void scan(context), RESCAN_DELAY_MS);
								},
								context,
							);
							if (!watched.ok) return;
							if (!alive) {
								await watched.value.stop(context);
								return;
							}
							held.stop = (ctx) => watched.value.stop(ctx);
						} catch {
							// No watch: the dashboard's Refresh and every write still read the vault again.
						}
					})();
					return held;
				},
				async (held, _reason, context) => {
					alive = false;
					if (held.timer !== undefined) clearTimeout(held.timer);
					await held.stop?.(context);
				},
			);

			/** Reads, changes and writes one note whole; then the vault again. */
			const rewrite = async (path: string, change: (text: string) => string, ctx: Ctx<PiRoamPrincipal>) => {
				const rel = vaultRelative(path);
				const { env, root: full } = await reach(ctx);
				const file = joinPath(full, rel);
				const before = await readText(env, file, ctx);
				const after = change(before);
				if (after !== before) await writeTextAtomically(env, file, after, ctx);
				await scan(ctx);
			};

			/** Makes the note's 1:1 session, as the person who asked, in `parent`, working in the vault's folder. */
			const makeNoteSession = async (
				parent: WorkspaceId,
				name: string,
				folder: string,
				firstMessage: string | undefined,
				ctx: Ctx<PiRoamPrincipal>,
			): Promise<SessionId> => {
				const caller = callerOfPrincipal(principal);
				const by =
					caller.kind === "person"
						? ({ kind: "person", person: caller.person } as const)
						: ({ kind: "plugin", plugin: vaultPlugin.name } as const);
				const make = async (root: Ctx<PiRoamPrincipal>): Promise<SessionId> => {
					const made = await makeWorkspace(
						await root.get(Things, {}),
						SessionWorkspace,
						{
							workspace: parent,
							name: name.slice(0, 120),
							input: { shared: true, location: { kind: "folder", location: { machine, folder } } },
							by,
						},
						root,
					);
					const session = sessionOf(made.workspace);
					if (firstMessage !== undefined) {
						const control = await root.get(SessionControl, { session });
						await control.send(
							{
								text: firstMessage,
								author: { kind: "plugin", plugin: vaultPlugin.name, name: "Vault" },
								requestId: uuidv7(),
								whenBusy: "followUp",
							},
							root,
						);
					}
					return session;
				};
				const rt = runtime.value;
				return rt === undefined ? make(ctx) : rt.host.root(make, ctx);
			};

			return {
				snapshot: own.derive([snapshot], ([value]) => value),
				status: own.derive([status], ([value]) => value),

				refresh: async (_args, ctx) => {
					await scan(ctx);
					return null;
				},

				readNote: async ({ relativePath }, ctx) => {
					const rel = vaultRelative(relativePath);
					const { env, root: full } = await reach(ctx);
					const fullPath = joinPath(full, rel);
					return { relativePath: rel, fullPath, content: await readText(env, fullPath, ctx) };
				},

				createFromTemplate: async (input, ctx): Promise<CreateFromTemplateResult> => {
					const now = new Date();
					const rendered = renderVaultTemplate(
						{
							kind: input.kind,
							...(input.title !== undefined ? { title: input.title } : {}),
							...(input.status !== undefined ? { status: input.status } : {}),
							...(input.priority !== undefined ? { priority: input.priority } : {}),
							...(input.tags !== undefined ? { tags: input.tags } : {}),
							...(input.attendees !== undefined ? { attendees: input.attendees } : {}),
							...(input.due !== undefined ? { due: input.due } : {}),
							...(input.scheduled !== undefined ? { scheduled: input.scheduled } : {}),
							...(input.positionId !== undefined ? { positionId: input.positionId } : {}),
							...(input.date !== undefined ? { date: input.date } : {}),
							...(input.time !== undefined ? { time: input.time } : {}),
							...(input.body !== undefined ? { body: input.body } : {}),
						},
						now,
					);
					const rel = vaultRelative(rendered.relativePath);
					const { env, root: full } = await reach(ctx);
					const fullPath = joinPath(full, rel);
					const there = await env.exists(fullPath, ctx);
					if (there.ok && there.value) {
						if (input.kind === "journal") {
							// AGENTS.md: a journal gets a timestamped entry in its day's file, its metadata kept.
							const before = await readText(env, fullPath, ctx);
							const time = (input.time ?? "").trim() || formatTimeHm(now);
							await writeTextAtomically(
								env,
								fullPath,
								appendJournalTimestampEntry(before, time, input.body),
								ctx,
							);
							await scan(ctx);
							return { status: "appended", relativePath: rel, fullPath };
						}
						// AGENTS.md: an existing file name conflicts; ask before merging or overwriting.
						if (input.overwrite !== true) return { status: "conflict", relativePath: rel, fullPath };
					}
					await writeTextAtomically(env, fullPath, rendered.content, ctx);
					await scan(ctx);
					return { status: "created", relativePath: rel, fullPath };
				},

				updateTask: async ({ relativePath, status: taskStatus, priority, due, scheduled, tags }, ctx) => {
					await rewrite(
						relativePath,
						(text) =>
							updateFrontmatterFields(text, {
								...(taskStatus !== undefined ? { status: taskStatus } : {}),
								...(priority !== undefined ? { priority } : {}),
								...(due !== undefined ? { due } : {}),
								...(scheduled !== undefined ? { scheduled } : {}),
								...(tags !== undefined ? { tags } : {}),
							}),
						ctx,
					);
					return null;
				},

				toggleMeetingAction: async ({ meetingPath, lineIndex }, ctx) => {
					await rewrite(meetingPath, (text) => toggleMarkdownCheckboxAtLine(text, lineIndex), ctx);
					return null;
				},

				startNoteConversation: async (
					{ relativePath, parent, prompt },
					ctx,
				): Promise<StartNoteConversationResult> => {
					const rel = vaultRelative(relativePath);
					const { env, root: full } = await reach(ctx);
					const fullPath = joinPath(full, rel);
					const records = await readSessionRecords(env, full, ctx);
					const existing = getNoteSession(records, rel);
					if (existing?.sessionId !== undefined) {
						return { session: existing.sessionId as SessionId, fullPath, relativePath: rel, created: false };
					}
					const there = await env.exists(fullPath, ctx);
					if (!there.ok || !there.value) throw invalid("args", `vault: note '${rel}' does not exist`);
					// A record imported from pi-obsidian keeps its own title (but its slash commands).
					const title =
						existing?.title !== undefined && !existing.title.startsWith("/")
							? existing.title
							: defaultNoteSessionTitle(rel);
					const asked = prompt?.trim();
					const session = await makeNoteSession(
						parent,
						title,
						full,
						asked ? `About the vault note \`${fullPath}\`:\n\n${asked}` : undefined,
						ctx,
					);
					await writeSessionRecords(
						env,
						full,
						upsertNoteSession(records, { notePath: rel, sessionId: session, title }),
						ctx,
					);
					await scan(ctx);
					return { session, fullPath, relativePath: rel, created: true };
				},

				unlinkNoteConversation: async ({ relativePath }, ctx) => {
					const rel = vaultRelative(relativePath);
					const { env, root: full } = await reach(ctx);
					const records = await readSessionRecords(env, full, ctx);
					await writeSessionRecords(env, full, removeNoteSession(records, rel), ctx);
					await scan(ctx);
					return null;
				},

				moveNote: async ({ oldPath, newPath }, ctx) => {
					const from = vaultRelative(oldPath);
					const to = vaultRelative(newPath);
					const { env, root: full } = await reach(ctx);
					const target = await env.exists(joinPath(full, to), ctx);
					if (target.ok && target.value) throw invalid("args", `vault: '${to}' exists already`);
					const made = await env.createDir(parentOf(joinPath(full, to)), { recursive: true }, ctx);
					if (!made.ok) throw invalid("args", `vault: ${made.error.message}`);
					const moved = await env.renameFile(joinPath(full, from), joinPath(full, to), ctx);
					if (!moved.ok) throw invalid("args", `vault: ${moved.error.message}`);
					const records = await readSessionRecords(env, full, ctx);
					await writeSessionRecords(env, full, moveNoteInSessionIndex(records, from, to), ctx);
					await scan(ctx);
					return null;
				},
			};
		},
		{
			// A person with Use on the machine at the place: the vault is read and written there as they could
			// themselves.
			admit: (params, principal, own) => {
				const caller = callerOfPrincipal(principal);
				if (caller.kind !== "person") return constant(deny("vault: a vault is opened by people"));
				return own.derive([placeAccess(params, caller, own)], ([access]) =>
					access.kind === "use"
						? allow({})
						: access.kind === "none"
							? deny(access.denial.text, access.denial.message)
							: deny("vault: opening a vault needs Use on its machine"),
				);
			},
		},
	);
});
