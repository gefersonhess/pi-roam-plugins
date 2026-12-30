import assert from "node:assert/strict";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, it } from "node:test";
import type { SessionId } from "@earendil-works/pi-roam/v1";
import {
	parseIntervalMinutes,
	parseTomlBool,
	parseTomlDocument,
	parseTomlString,
	parseTomlStringArray,
	withReadOnlySqlite,
} from "../src/legacy-import.ts";
import { pollerWords, shortRepo, timeAgo } from "../src/poller.ts";
import {
	buildDebugConversationPrompt,
	DEFAULT_ARCHIVE_BUSY_TIMEOUT_MS,
	resolveRetrySession,
	shouldAutoArchiveRun,
} from "../src/run-session.ts";
import { resolveSecret, ShellEnvCache } from "../src/secrets.ts";

describe("secrets", () => {
	it("prefers Vault over ShellEnvCache over process.env", async () => {
		const shell = new ShellEnvCache();
		shell.set("MY_TOKEN", "from-shell");
		const env = { MY_TOKEN: "from-env" };

		const v1 = await resolveSecret({
			readVault: async () => "from-vault",
			shellCache: shell,
			envVar: "MY_TOKEN",
			env,
		});
		assert.deepEqual(v1, { value: "from-vault", source: "vault" });

		const v2 = await resolveSecret({
			readVault: async () => null,
			shellCache: shell,
			envVar: "MY_TOKEN",
			env,
		});
		assert.deepEqual(v2, { value: "from-shell", source: "shell" });

		shell.set("MY_TOKEN", undefined);
		const v3 = await resolveSecret({
			readVault: async () => null,
			shellCache: shell,
			envVar: "MY_TOKEN",
			env,
		});
		assert.deepEqual(v3, { value: "from-env", source: "env" });
	});
});

describe("poller", () => {
	it("formats poller words, tones, shortRepo and timeAgo", () => {
		const now = 1_700_000_000_000;
		assert.equal(timeAgo(now - 5 * 60_000, now), "5m ago");
		assert.equal(shortRepo("https://github.concur.com/strat/kms-lite.git"), "strat/kms-lite");

		const ok = pollerWords("ok", now - 2 * 60_000, { repos: 6, started: 2, retried: 1 }, now);
		assert.equal(ok.tone, "pass");
		assert.match(ok.text, /Checked 6 repos · 2m ago · 2 runs started \(1 retry\)/);

		const fail = pollerWords("failing", now - 60_000, { error: "401" }, now);
		assert.equal(fail.tone, "fail");
		assert.match(fail.text, /Polling failing 1m ago: 401/);
	});
});

describe("run-session", () => {
	const sid = "01a20000-0000-7000-8000-000000000001" as SessionId;

	it("auto-archives only ok/skipped/discarded once idle or past timeout", () => {
		assert.equal(
			shouldAutoArchiveRun({
				outcome: "failed",
				sessionId: sid,
				sessionArchived: false,
				sessionBusy: false,
				endedAtMs: 1000,
			}),
			false,
		);
		assert.equal(
			shouldAutoArchiveRun({
				outcome: "skipped",
				sessionId: sid,
				sessionArchived: false,
				sessionBusy: false,
				endedAtMs: 1000,
			}),
			true,
		);
		assert.equal(
			shouldAutoArchiveRun({
				outcome: "ok",
				sessionId: sid,
				sessionArchived: false,
				sessionBusy: true,
				endedAtMs: 1000,
				nowMs: 1000 + DEFAULT_ARCHIVE_BUSY_TIMEOUT_MS,
			}),
			true,
		);
	});

	it("reuses alive unarchived session on retry and builds debug prompt", () => {
		assert.deepEqual(resolveRetrySession(sid, true, false), { mode: "reuse", sessionId: sid });
		assert.deepEqual(resolveRetrySession(sid, true, true), { mode: "create" });

		const prompt = buildDebugConversationPrompt({
			pluginTitle: "Mene",
			runTitle: "jira_workflow.kms-operator",
			runId: "01965f30",
			repo: "strat/kms-operator",
			outcome: "failed",
			recentErrors: ["auth.error service=JIRA"],
		});
		assert.match(prompt, /jira_workflow\.kms-operator/);
		assert.match(prompt, /auth\.error service=JIRA/);
	});
});

describe("legacy-import", () => {
	it("parses TOML sections, array-of-tables, multi-line arrays, and intervals", () => {
		const doc = parseTomlDocument(`
[daemon.scheduler]
poll_interval = "10m" # comment

[[daemon.jira_workflow]]
id = "kms-lite"
dry_run = false
deploy_envs = [
  "apj1",
  "eu2",
]
`);
		assert.equal(
			parseIntervalMinutes(parseTomlString(doc.tables["daemon.scheduler"]?.["poll_interval"] ?? ""), 30),
			10,
		);
		const wf = doc.arrayTables["daemon.jira_workflow"]?.[0];
		assert.ok(wf);
		assert.equal(parseTomlString(wf["id"] ?? ""), "kms-lite");
		assert.equal(parseTomlBool(wf["dry_run"] ?? ""), false);
		assert.deepEqual(parseTomlStringArray(wf["deploy_envs"] ?? ""), ["apj1", "eu2"]);
	});

	it("reads a real SQLite DB read-only via node:sqlite", () => {
		const dir = mkdtempSync(join(tmpdir(), "ops-kit-sqlite-"));
		try {
			const dbPath = join(dir, "test.db");
			const rw = new DatabaseSync(dbPath);
			rw.exec("CREATE TABLE items (id TEXT PRIMARY KEY, val INTEGER); INSERT INTO items VALUES ('a', 42);");
			rw.close();

			const rows = withReadOnlySqlite(dbPath, (db) =>
				db
					.prepare("SELECT id, val FROM items")
					.all()
					.map((r) => ({ ...r })),
			);
			assert.deepEqual(rows, [{ id: "a", val: 42 }]);
			assert.equal(
				withReadOnlySqlite(join(dir, "missing.db"), () => []),
				null,
			);
		} finally {
			rmSync(dir, { recursive: true, force: true });
		}
	});
});
