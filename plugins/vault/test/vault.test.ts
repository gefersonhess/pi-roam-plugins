import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
	effectiveTagsOf,
	extractMeetingActionItems,
	isExcludedWorkPath,
	parseNoteMetadata,
	toggleMarkdownCheckboxAtLine,
	updateFrontmatterFields,
} from "../src/frontmatter.ts";
import {
	getNoteSession,
	importLegacyPiAgentSessions,
	moveNoteInSessionIndex,
	removeNoteSession,
	upsertNoteSession,
} from "../src/session-index.ts";
import { DEFAULT_TASKNOTES_CONFIG, parseTaskItem, sortTasksByPriority } from "../src/tasknotes.ts";
import { appendJournalTimestampEntry, renderVaultTemplate, slugifyTitle } from "../src/templates.ts";
import { buildVaultSnapshot } from "../src/vault-scanner.ts";

describe("gefersonhess.vault core engine", () => {
	it("parses frontmatter and preserves Org-mode provenance on updates", () => {
		const sample = [
			"---",
			'title: "Discuss CMK customer journey"',
			'type: "meeting"',
			'tags: ["cmk"]',
			'source: "notes.org:50-58"',
			'org_tags: ["meeting", "cmk"]',
			'date: "2026-04-13"',
			'org_sections: [{"heading": "Can they create a formation?", "line": 54, "timestamp": "<2026-04-13 Mon>"}]',
			"---",
			"",
			"# Discuss CMK customer journey",
			"",
			"Body text stays untouched.",
		].join("\n");

		const meta = parseNoteMetadata("meetings/2026-04-13-discuss-cmk-customer-journey.md", sample);
		assert.equal(meta.title, "Discuss CMK customer journey");
		assert.equal(meta.type, "meeting");
		assert.equal(meta.source, "notes.org:50-58");
		assert.deepEqual(meta.tags, ["cmk"]);
		assert.deepEqual(meta.orgTags, ["meeting", "cmk"]);
		assert.equal(meta.orgSections.length, 1);
		assert.equal(meta.orgSections[0]?.line, 54);
		assert.deepEqual(effectiveTagsOf(meta), ["cmk", "meeting"]);

		const updated = updateFrontmatterFields(sample, { tags: ["cmk", "garden"] });
		const reparsed = parseNoteMetadata("meetings/2026-04-13-discuss-cmk-customer-journey.md", updated);
		assert.deepEqual(reparsed.tags, ["cmk", "garden"]);
		assert.equal(reparsed.source, "notes.org:50-58");
		assert.deepEqual(reparsed.orgTags, ["meeting", "cmk"]);
		assert.equal(reparsed.orgSections[0]?.timestamp, "<2026-04-13 Mon>");
		assert.ok(reparsed.body.includes("Body text stays untouched."));
	});

	it("parses TaskNotes statuses and flags unmapped or empty statuses for triage", () => {
		const openTask = parseTaskItem(
			"tasks/add-redis-support-to-tenant-registry.md",
			[
				"---",
				"title: Add redis support to tenant-registry",
				"type: task",
				"status: in-progress",
				"priority: medium",
				"dateCreated: 2026-12-16",
				"tags: [task, cmk, tenant-registry, redis]",
				"---",
				"# Add redis support",
			].join("\n"),
			DEFAULT_TASKNOTES_CONFIG,
		);
		assert.ok(openTask);
		assert.equal(openTask.status, "in-progress");
		assert.equal(openTask.statusLabel, "IN-PROGRESS");
		assert.equal(openTask.needsTriage, false);
		assert.equal(openTask.priorityWeight, 2);
		assert.deepEqual(openTask.tags, ["cmk", "tenant-registry", "redis"]);

		const draftTask = parseTaskItem(
			"tasks/rfc-tenant-registry-subscribe-hidden-rows.md",
			[
				"---",
				"title: RFC for Subscribe hidden tenant rows to Envoy (CNCMK-823)",
				"type: task",
				"status: draft",
				"priority: high",
				"dateCreated: 2026-12-29",
				"tags: [task, tenant-registry, jira]",
				"---",
			].join("\n"),
			DEFAULT_TASKNOTES_CONFIG,
		);
		assert.ok(draftTask);
		assert.equal(draftTask.needsTriage, true);
		assert.equal(draftTask.statusLabel, "Triage: draft");

		const sorted = sortTasksByPriority([openTask, draftTask]);
		assert.equal(sorted[0]?.path, "tasks/rfc-tenant-registry-subscribe-hidden-rows.md");
	});

	it("extracts and toggles meeting action items while ignoring code fences", () => {
		const meetingMd = [
			"---",
			'title: "Discuss crypto lock"',
			"type: meeting",
			'date: "2026-10-28"',
			"tags: [cmk]",
			"---",
			"## Key Points",
			"- [ ] Not an action item under key points",
			"## Action Items",
			"- [ ] [Geferson] Confirm crypto-lock grace period with KMS 2.0 team",
			"- [x] [Team] Already completed item",
			"```markdown",
			"- [ ] Ignored inside code fence",
			"```",
		].join("\n");

		const items = extractMeetingActionItems("meetings/2026-10-28-discuss-crypto-lock.md", meetingMd);
		assert.equal(items.length, 2);
		assert.equal(items[0]?.owner, "Geferson");
		assert.equal(items[0]?.checked, false);
		assert.equal(items[1]?.checked, true);

		const toggled = toggleMarkdownCheckboxAtLine(meetingMd, items[0]!.lineIndex);
		const after = extractMeetingActionItems("meetings/2026-10-28-discuss-crypto-lock.md", toggled);
		assert.equal(after[0]?.checked, true);
	});

	it("renders all 5 Obsidian templates with exact paths and YAML frontmatter", () => {
		const fixedNow = new Date("2026-12-30T14:25:00Z");

		const task = renderVaultTemplate(
			{
				kind: "task",
				title: "Rotate CMK seed in DR region!",
				priority: "high",
				tags: ["#cmk", "dr, kms-lite"],
				due: "2027-01-15",
				date: "2026-12-30",
			},
			fixedNow,
		);
		assert.equal(task.relativePath, "tasks/rotate-cmk-seed-in-dr-region.md");
		assert.ok(task.content.includes("status: open"));
		assert.ok(task.content.includes("priority: high"));
		assert.ok(task.content.includes('due: "2027-01-15"'));
		assert.ok(task.content.includes("tags: [task, cmk, dr, kms-lite]"));

		const meeting = renderVaultTemplate(
			{
				kind: "meeting",
				title: "CMK Provisioning Sync",
				tags: ["cmk", "leadership"],
				attendees: ["Geferson", "Daniel"],
				date: "2026-12-30",
			},
			fixedNow,
		);
		assert.equal(meeting.relativePath, "meetings/2026-12-30-cmk-provisioning-sync.md");
		assert.ok(meeting.content.includes("## Key Points"));
		assert.ok(meeting.content.includes("## Action Items"));

		const interview = renderVaultTemplate(
			{
				kind: "interview",
				title: "Maria Silva",
				positionId: "438769",
				tags: ["438769"],
				date: "2026-12-30",
			},
			fixedNow,
		);
		assert.equal(interview.relativePath, "interviews/2026-12-30-maria-silva.md");
		assert.ok(interview.content.includes('position_id: "438769"'));
		assert.ok(interview.content.includes("## Avaliação"));

		const journal = renderVaultTemplate(
			{
				kind: "journal",
				date: "2026-12-30",
				time: "09:30",
				body: "Reviewed KMS PRs #sidequest",
			},
			fixedNow,
		);
		assert.equal(journal.relativePath, "journal/2026/12/2026-12-30.md");
		assert.ok(journal.content.includes("## 09:30"));

		const appended = appendJournalTimestampEntry(journal.content, "14:15", "Planted the tomatoes.");
		assert.ok(appended.includes("## 09:30"));
		assert.ok(appended.includes("## 14:15"));
		assert.equal(slugifyTitle("  Hello, World! 2026  "), "hello-world-2026");
	});

	it("enforces strict 1:1 note-to-session binding and follows renamed notes", () => {
		const rawPiAgent = JSON.stringify({
			settings: { chatPlacement: "bottom" },
			sessions: [
				{ conversationId: 100, notePath: "", title: "/build", createdAt: 10, updatedAt: 20 },
				{
					conversationId: 1664,
					notePath: "tasks/create-tasks-for-cmk-workflows.md",
					title: "older",
					createdAt: 100,
					updatedAt: 200,
				},
				{
					conversationId: 1815,
					notePath: "tasks/create-tasks-for-cmk-workflows.md",
					title: "/mene newer",
					createdAt: 150,
					updatedAt: 300,
				},
			],
		});

		const imported = importLegacyPiAgentSessions(rawPiAgent);
		assert.equal(imported.chatPlacement, "bottom");
		assert.equal(imported.records.length, 1);
		assert.equal(imported.records[0]?.legacyConversationId, 1815);

		const bound = upsertNoteSession(imported.records, {
			notePath: "tasks/implement-rotation-of-bootstrap-keys.md",
			sessionId: "01a2c977-8dfc-7752-9881-05703cd5159a",
			now: 500,
		});
		assert.equal(bound.length, 2);
		assert.equal(
			getNoteSession(bound, "tasks/implement-rotation-of-bootstrap-keys.md")?.sessionId,
			"01a2c977-8dfc-7752-9881-05703cd5159a",
		);
		assert.equal(getNoteSession(bound, "tasks/note-without-chat.md"), undefined);

		const moved = moveNoteInSessionIndex(
			bound,
			"tasks/implement-rotation-of-bootstrap-keys.md",
			"tasks/rotate-bootstrap-keys.md",
		);
		assert.equal(getNoteSession(moved, "tasks/implement-rotation-of-bootstrap-keys.md"), undefined);
		assert.equal(
			getNoteSession(moved, "tasks/rotate-bootstrap-keys.md")?.sessionId,
			"01a2c977-8dfc-7752-9881-05703cd5159a",
		);

		const afterRemove = removeNoteSession(moved, "tasks/rotate-bootstrap-keys.md");
		assert.equal(afterRemove.length, 1);
	});

	it("excludes own/, #own, and templates/ when building a VaultSnapshot", () => {
		assert.equal(isExcludedWorkPath("own/journal/2026-12-30.md"), true);
		assert.equal(isExcludedWorkPath("templates/task.md"), true);
		assert.equal(isExcludedWorkPath("notes/secret.md", { tags: ["own"], orgTags: [] }), true);

		const snap = buildVaultSnapshot({
			root: "/home/ana/notes",
			files: [
				{
					path: "tasks/t1.md",
					content: "---\ntitle: T1\ntype: task\nstatus: open\npriority: high\ntags: [task, cmk]\n---\n# T1",
				},
				{
					path: "own/personal.md",
					content: "---\ntitle: Private\ntags: [own]\n---\n# Private",
				},
				{
					path: "templates/task.md",
					content: "---\ntitle: Template\n---",
				},
			],
			sessions: [
				{
					notePath: "tasks/t1.md",
					sessionId: "sess-1",
					title: "Note: t1",
					createdAt: 1,
					updatedAt: 2,
				},
			],
		});

		assert.equal(snap.totalNotes, 1);
		assert.equal(snap.tasks.length, 1);
		assert.equal(snap.notes[0]?.hasConversation, true);
		assert.equal(snap.notes[0]?.sessionId, "sess-1");
	});
});
