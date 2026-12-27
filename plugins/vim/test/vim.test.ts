import assert from "node:assert/strict";
import test from "node:test";
import type { PaneId } from "@earendil-works/pi-roam/v1/web/layout";
import { PART_CHANGES, toggleSidePart } from "../src/commands.ts";
import { generateHintLabels } from "../src/jump-hints.ts";
import { INITIAL_VIM_STATE, stepVim, type VimState } from "../src/vim-engine.ts";
import { DEFAULT_LEADER_ENTRIES, groupWhichKeyEntries, normalizeLeaderSecondKey } from "../src/which-key.ts";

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

	// Space in Normal mode triggers leader
	const leader = stepVim(state, { text, cursor }, { key: " " });
	assert.equal(leader.handled, true);
	assert.deepEqual(leader.effect, { kind: "leader" });

	// Ctrl+d in Normal mode scrolls transcript down
	const scroll = stepVim(state, { text, cursor }, { key: "d", ctrlKey: true });
	assert.equal(scroll.handled, true);
	assert.deepEqual(scroll.effect, { kind: "scroll-transcript", direction: "down" });

	// i enters Insert mode
	const ins = stepVim(state, { text, cursor }, { key: "i" });
	assert.equal(ins.state.mode, "insert");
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
	assert.ok(DEFAULT_LEADER_ENTRIES.some((e) => e.key === "g" && e.commandId === "gefersonhess.vim.toggle-changes"));
	assert.equal(normalizeLeaderSecondKey({ key: " " }), "space");
	assert.equal(normalizeLeaderSecondKey({ key: "g" }), "g");
	assert.equal(normalizeLeaderSecondKey({ key: "Y", shiftKey: true }), "shift+y");
	assert.equal(normalizeLeaderSecondKey({ key: ":" }), ";");
});
