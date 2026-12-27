import assert from "node:assert/strict";
import test from "node:test";
import { parseKey } from "@earendil-works/pi-roam/v1";
import type { PaneId } from "@earendil-works/pi-roam/v1/web/layout";
import {
	chooseNeighbourPane,
	PART_CHANGES,
	type PaneBox,
	resolveNextTabPane,
	resolveNthTabPane,
	resolveSessionStatus,
	sessionStatusBadge,
	sessionStatusPriority,
	toggleSidePart,
	VIM_COMMANDS,
} from "../src/commands.ts";
import { generateHintLabels } from "../src/jump-hints.ts";
import { leaderEventKey, matchesInsertLeader } from "../src/preferences.ts";
import { INITIAL_VIM_STATE, stepVim, type VimState } from "../src/vim-engine.ts";
import {
	buildLiveLeaderEntries,
	DEFAULT_LEADER_ENTRIES,
	groupWhichKeyEntries,
	normalizeLeaderSecondKey,
	resolveLeaderEntry,
} from "../src/which-key.ts";

test("toggleSidePart opens when closed and closes when open", () => {
	const opened: string[] = [];
	const closed: PaneId[] = [];
	const action1 = toggleSidePart(
		{
			views: [],
			open: (pick) => {
				if (pick.kind === "part") opened.push(pick.part);
			},
			close: (panes) => closed.push(...panes),
		},
		PART_CHANGES,
	);
	assert.equal(action1, "opened");
	assert.deepEqual(opened, ["pi.vcs.changes"]);
	assert.deepEqual(closed, []);

	const action2 = toggleSidePart(
		{
			views: [
				{
					pane: "side:pi.vcs.changes" as PaneId,
					kind: "part",
					title: "Changes",
					icon: undefined,
					unseen: false,
					closable: true,
					pending: false,
					shown: true,
				},
			],
			open: () => {},
			close: (panes) => closed.push(...panes),
		},
		PART_CHANGES,
	);
	assert.equal(action2, "closed");
	assert.deepEqual(closed, ["side:pi.vcs.changes"]);
});

test("stepVim transitions between Insert, Normal, Visual and handles motions and edits", () => {
	// Start in Insert mode, press Escape -> Normal mode
	let state: VimState = INITIAL_VIM_STATE;
	let text = "hello world\nsecond line";
	let cursor = 5;

	const esc = stepVim(state, { text, cursor }, { key: "Escape" });
	assert.equal(esc.handled, true);
	assert.equal(esc.state.mode, "normal");
	assert.equal(esc.effect.kind, "cursor");
	if (esc.effect.kind === "cursor") cursor = esc.effect.cursor;
	state = esc.state;
	assert.equal(cursor, 4);

	// w moves to start of "world" (index 6)
	const w = stepVim(state, { text, cursor }, { key: "w" });
	assert.equal(w.effect.kind, "cursor");
	if (w.effect.kind === "cursor") cursor = w.effect.cursor;
	assert.equal(cursor, 6);

	// dw deletes "world"
	const d = stepVim(state, { text, cursor }, { key: "d" });
	state = d.state;
	assert.equal(state.pendingOp, "d");
	const dw = stepVim(state, { text, cursor }, { key: "w" });
	state = dw.state;
	assert.equal(dw.effect.kind, "edit");
	if (dw.effect.kind === "edit") {
		text = dw.effect.text;
		cursor = dw.effect.cursor;
	}
	assert.equal(text, "hello second line");
	assert.equal(state.register, "world\n");

	// u undoes the deletion
	const u = stepVim(state, { text, cursor }, { key: "u" });
	state = u.state;
	assert.equal(u.effect.kind, "edit");
	if (u.effect.kind === "edit") {
		text = u.effect.text;
		cursor = u.effect.cursor;
	}
	assert.equal(text, "hello world\nsecond line");

	// Space in Normal mode triggers leader; custom leader key (e.g. ",") also works
	const leader = stepVim(state, { text, cursor }, { key: " " });
	assert.equal(leader.handled, true);
	assert.deepEqual(leader.effect, { kind: "leader" });

	const commaLeader = stepVim(state, { text, cursor }, { key: "," }, leaderEventKey(","));
	assert.equal(commaLeader.handled, true);
	assert.deepEqual(commaLeader.effect, { kind: "leader" });
	assert.equal(matchesInsertLeader({ key: " ", code: "Space", ctrlKey: true }, "ctrl+space"), true);
	assert.equal(matchesInsertLeader({ key: ";", code: "Semicolon", ctrlKey: true }, "ctrl+;"), true);
	assert.equal(matchesInsertLeader({ key: " ", code: "Space", altKey: true }, "alt+space"), true);
	assert.equal(matchesInsertLeader({ key: " ", code: "Space", ctrlKey: true }, "none"), false);

	// Ctrl+d in Normal mode scrolls transcript down
	const scroll = stepVim(state, { text, cursor }, { key: "d", ctrlKey: true });
	assert.equal(scroll.handled, true);
	assert.deepEqual(scroll.effect, { kind: "scroll-transcript", direction: "down" });

	// H / L and gt / gT in Normal mode switch tabs
	const prevTab = stepVim(state, { text, cursor }, { key: "H", shiftKey: true });
	assert.equal(prevTab.handled, true);
	assert.deepEqual(prevTab.effect, { kind: "switch-tab", direction: "prev" });

	const nextTab = stepVim(state, { text, cursor }, { key: "L", shiftKey: true });
	assert.equal(nextTab.handled, true);
	assert.deepEqual(nextTab.effect, { kind: "switch-tab", direction: "next" });

	const g = stepVim(state, { text, cursor }, { key: "g" });
	const gt = stepVim(g.state, { text, cursor }, { key: "t" });
	assert.deepEqual(gt.effect, { kind: "switch-tab", direction: "next" });

	const g2 = stepVim(state, { text, cursor }, { key: "g" });
	const gT = stepVim(g2.state, { text, cursor }, { key: "T", shiftKey: true });
	assert.deepEqual(gT.effect, { kind: "switch-tab", direction: "prev" });

	// i enters Insert mode
	const ins = stepVim(state, { text, cursor }, { key: "i" });
	assert.equal(ins.state.mode, "insert");
});

test("resolveNextTabPane, resolveNthTabPane and chooseNeighbourPane navigate tabs and splits", () => {
	const pChat = "transcript" as PaneId;
	const pChanges = "side:pi.vcs.changes" as PaneId;
	const pFiles = "side:pi.files.pane" as PaneId;
	const pTerm = "side:pi.terminals.pane" as PaneId;

	const tabs = {
		shown: pChat,
		views: [
			{ pane: pChat, kind: "transcript" as const, title: "Chat", icon: undefined, unseen: false, closable: false, pending: false, shown: true },
			{ pane: pChanges, kind: "part" as const, title: "Changes", icon: undefined, unseen: false, closable: true, pending: false, shown: false },
			{ pane: pFiles, kind: "part" as const, title: "Files", icon: undefined, unseen: false, closable: true, pending: false, shown: false },
		],
	};

	assert.equal(resolveNextTabPane(tabs, pChat, 1), pChanges);
	assert.equal(resolveNextTabPane(tabs, pChanges, 1), pFiles);
	assert.equal(resolveNextTabPane(tabs, pFiles, 1), pChat);
	assert.equal(resolveNextTabPane(tabs, pChat, -1), pFiles);

	assert.equal(resolveNthTabPane(tabs, 1), pChat);
	assert.equal(resolveNthTabPane(tabs, 2), pChanges);
	assert.equal(resolveNthTabPane(tabs, 3), pFiles);
	assert.equal(resolveNthTabPane(tabs, 4), undefined);

	const boxes: PaneBox[] = [
		{ pane: pChat, left: 0, top: 0, right: 600, bottom: 500 },
		{ pane: pTerm, left: 0, top: 501, right: 600, bottom: 800 },
		{ pane: pChanges, left: 601, top: 0, right: 1200, bottom: 800 },
	];

	assert.equal(chooseNeighbourPane(boxes, pChat, "right"), pChanges);
	assert.equal(chooseNeighbourPane(boxes, pChat, "down"), pTerm);
	assert.equal(chooseNeighbourPane(boxes, pTerm, "up"), pChat);
	assert.equal(chooseNeighbourPane(boxes, pTerm, "right"), pChanges);
	assert.equal(chooseNeighbourPane(boxes, pChanges, "left"), pChat);
});

test("generateHintLabels produces single and two-letter home-row labels", () => {
	const small = generateHintLabels(4, "asdf");
	assert.deepEqual(small, ["a", "s", "d", "f"]);

	const large = generateHintLabels(6, "as");
	assert.deepEqual(large, ["aa", "as", "sa", "ss"]);
});

test("groupWhichKeyEntries and normalizeLeaderSecondKey cover unified Leader bindings", () => {
	const groups = groupWhichKeyEntries();
	assert.equal(groups.length, 4);
	assert.ok(DEFAULT_LEADER_ENTRIES.some((e) => e.key === "space" && e.commandId === "gefersonhess.vim.switch-session"));
	assert.ok(DEFAULT_LEADER_ENTRIES.some((e) => e.key === "w" && e.commandId === "gefersonhess.vim.switch-project"));
	assert.equal(resolveLeaderEntry(".")?.commandId, "gefersonhess.vim.switch-project");
	assert.ok(DEFAULT_LEADER_ENTRIES.some((e) => e.key === "g" && e.commandId === "gefersonhess.vim.toggle-changes"));
	assert.ok(DEFAULT_LEADER_ENTRIES.some((e) => e.key === "d" && e.commandId === "gefersonhess.vim.toggle-pinpoint"));
	assert.ok(DEFAULT_LEADER_ENTRIES.some((e) => e.key === "shift+d" && e.commandId === "gefersonhess.vim.review-notes"));
	assert.equal(normalizeLeaderSecondKey({ key: " " }), "space");
	assert.equal(normalizeLeaderSecondKey({ key: "g" }), "g");
	assert.equal(normalizeLeaderSecondKey({ key: "Y", shiftKey: true }), "shift+y");
	assert.equal(normalizeLeaderSecondKey({ key: ":" }), ";");
	assert.equal(normalizeLeaderSecondKey({ key: "?" }), "?");
	assert.deepEqual(resolveLeaderEntry("2")?.args, 2);
	assert.equal(resolveLeaderEntry("2")?.commandId, "pi.layout.tab");
	assert.equal(resolveLeaderEntry("shift+h")?.commandId, "pi.layout.move-left");

	// Custom user binding in Pi Roam's Keyboard Shortcuts UI / keybindings.json overrides & extends Which-Key dynamically
	const customStep = parseKey("space b");
	assert.equal(customStep.kind, "key");
	if (customStep.kind === "key") {
		const live = buildLiveLeaderEntries(
			new Map([
				[
					"pi.files.open",
					[{ command: "pi.files.open", text: customStep.text, steps: customStep.steps, args: undefined }],
				],
			]),
			(id) => (id === "pi.files.open" ? "Open file…" : undefined),
		);
		assert.equal(resolveLeaderEntry("b", live.bySecondKey)?.commandId, "pi.files.open");
		assert.equal(resolveLeaderEntry("b", live.bySecondKey)?.label, "Open file…");
	}
	// Custom leader key adapts double-tap session switcher and discovers custom `<leader> <key>` chords
	const commaBinding = parseKey(", z");
	assert.equal(commaBinding.kind, "key");
	if (commaBinding.kind === "key") {
		const liveComma = buildLiveLeaderEntries(
			new Map([
				[
					"pi.layout.zoom",
					[{ command: "pi.layout.zoom", text: commaBinding.text, steps: commaBinding.steps, args: undefined }],
				],
			]),
			() => undefined,
			",",
			"ctrl+;",
		);
		assert.equal(resolveLeaderEntry(",", liveComma.bySecondKey)?.commandId, "gefersonhess.vim.switch-session");
		assert.equal(resolveLeaderEntry("z", liveComma.bySecondKey)?.commandId, "pi.layout.zoom");
	}
	assert.ok(VIM_COMMANDS.some((c) => c.id === "gefersonhess.vim.scroll-down"));
	assert.ok(VIM_COMMANDS.some((c) => c.id === "gefersonhess.vim.annotate-comment"));
	assert.ok(VIM_COMMANDS.some((c) => c.id === "gefersonhess.vim.edit-keybindings"));
});

test("resolveSessionStatus and sessionStatusPriority rank waiting > failed > working > idle", () => {
	const waitingSet = new Set(["s-blocked"]);
	assert.equal(resolveSessionStatus("s-blocked", "working", waitingSet), "waiting");
	assert.equal(resolveSessionStatus("s-needs", "needs-you", waitingSet), "waiting");
	assert.equal(resolveSessionStatus("s-failed", "failed", waitingSet), "failed");
	assert.equal(resolveSessionStatus("s-working", "working", waitingSet), "working");
	assert.equal(resolveSessionStatus("s-idle", "none", waitingSet), "idle");

	assert.ok(sessionStatusPriority("waiting") < sessionStatusPriority("failed"));
	assert.ok(sessionStatusPriority("failed") < sessionStatusPriority("working"));
	assert.ok(sessionStatusPriority("working") < sessionStatusPriority("idle"));
	assert.equal(sessionStatusBadge("waiting"), "Waiting");
	assert.equal(sessionStatusBadge("working"), "Working");
	assert.equal(sessionStatusBadge("idle"), undefined);
});
