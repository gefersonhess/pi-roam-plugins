import assert from "node:assert/strict";
import { mkdir, mkdtemp, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, describe, it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import {
	expandHome,
	readMarkdownFiles,
	readSessionRecords,
	readTaskNotesConfig,
	type VaultEnv,
	writeSessionRecords,
	writeTextAtomically,
} from "../src/vault-files.ts";

/** A machine's environment over this machine's files, as pi-env's answers them: results, never throws. */
const env: VaultEnv = {
	readTextFile: async (path) => attempt(() => readFile(path, "utf8")),
	writeFile: async (path, content) => attempt(() => writeFile(path, content)),
	renameFile: async (from, to) => attempt(() => rename(from, to)),
	exists: async (path) => attempt(async () => (await stat(path).catch(() => undefined)) !== undefined),
	createDir: async (path) => attempt(async () => void (await mkdir(path, { recursive: true }))),
	listDir: async (path) =>
		attempt(async () =>
			Promise.all(
				(await readdir(path, { withFileTypes: true })).map(async (entry) => ({
					name: entry.name,
					kind: entry.isDirectory() ? ("directory" as const) : ("file" as const),
					size: (await stat(join(path, entry.name))).size,
				})),
			),
		),
};

async function attempt<T>(run: () => Promise<T>) {
	try {
		return { ok: true as const, value: await run() };
	} catch (error) {
		return { ok: false as const, error: error as Error };
	}
}

describe("the vault's files on a machine", () => {
	let root = "";
	before(async () => {
		root = await mkdtemp(join(tmpdir(), "vault-"));
		const put = async (path: string, text: string) => {
			await mkdir(join(root, path, ".."), { recursive: true });
			await writeFile(join(root, path), text);
		};
		await put("tasks/water.md", "---\ntitle: Water the beds\ntype: task\nstatus: open\n---\n");
		await put(
			"meetings/2027-04-01-garden.md",
			"---\ntitle: Garden\ntype: meeting\n---\n## Action Items\n- [ ] Buy seeds\n",
		);
		await put("own/diary.md", "---\ntitle: Diary\n---\n");
		await put("templates/task.md", "---\ntitle: '{{title}}'\n---\n");
		await put(".obsidian/plugins/tasknotes/data.json", JSON.stringify({ tasksFolder: "todo" }));
		await put("notes/image.png", "not markdown");
	});
	after(async () => rm(root, { recursive: true, force: true }));

	it("reads the notes in the documented folders, leaving out own/, templates/ and hidden ones", async () => {
		const files = await readMarkdownFiles(env, root, context);
		assert.deepEqual(files.map((file) => file.path).sort(), ["meetings/2027-04-01-garden.md", "tasks/water.md"]);
	});

	it("reads TaskNotes' settings from .obsidian", async () => {
		assert.equal((await readTaskNotesConfig(env, root, context)).tasksFolder, "todo");
	});

	it("keeps the 1:1 index in .obsidian, merging pi-obsidian's records for notes without one", async () => {
		await writeTextAtomically(
			env,
			join(root, ".obsidian/plugins/pi-agent/data.json"),
			JSON.stringify({
				sessions: [
					{ conversationId: 7, notePath: "tasks/water.md", title: "Old", createdAt: 1, updatedAt: 1 },
					{
						conversationId: 8,
						notePath: "meetings/2027-04-01-garden.md",
						title: "Old 2",
						createdAt: 1,
						updatedAt: 1,
					},
				],
			}),
			context,
		);
		await writeSessionRecords(
			env,
			root,
			[{ notePath: "tasks/water.md", sessionId: "s-1", title: "Water", createdAt: 2, updatedAt: 3 }],
			context,
		);
		const records = await readSessionRecords(env, root, context);
		assert.deepEqual(
			records.map((record) => [record.notePath, record.sessionId ?? null, record.legacyConversationId ?? null]),
			[
				["tasks/water.md", "s-1", null],
				["meetings/2027-04-01-garden.md", null, 8],
			],
		);
		assert.deepEqual(
			(await readdir(join(root, ".obsidian"))).filter((name) => name.endsWith(".tmp")),
			[],
			"no temporary file is left behind",
		);
	});

	it("names a folder in the home folder with ~/", () => {
		assert.equal(expandHome("~/notes/", "/home/ana"), "/home/ana/notes");
		assert.equal(expandHome("/srv/notes", "/home/ana"), "/srv/notes");
	});
});
