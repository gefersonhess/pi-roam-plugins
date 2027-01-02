import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { keyTokens, leaderOf, leaderStep, leaderTable, SPACE } from "../leader.ts";
import { readVimrc } from "../vimrc.ts";

describe("the note's leader", () => {
	it("has the editor's view chords without a vimrc", () => {
		const table = leaderTable(undefined, SPACE);
		const step = leaderStep(table, ["v"]);
		assert.equal(step.kind, "more");
		assert.deepEqual(step.kind === "more" ? step.next.map((each) => each.key) : [], ["b", "l", "r", "w"]);
		const run = leaderStep(table, ["v", "b"]);
		assert.deepEqual(run.kind === "run" ? run.entry.resolved : undefined, { kind: "editor", action: "viewBoth" });
		assert.equal(leaderStep(table, ["q"]).kind, "none");
	});

	it("takes the vimrc's leader maps that run an ex command, over the defaults for the same keys", () => {
		const vimrc = readVimrc(
			[
				'let mapleader = " "',
				"exmap toggle_preview obcommand markdown:toggle-preview",
				"exmap note_checkbox obcommand editor:toggle-checklist-status",
				"nmap <Space>cP :toggle_preview<CR>",
				"nmap <Space>nt :note_checkbox<CR>",
				"nmap <Space>x dd",
			].join("\n"),
		);
		assert.equal(leaderOf(vimrc, "vimrc"), SPACE);
		const table = leaderTable(vimrc, SPACE);
		const nt = leaderStep(table, ["n", "t"]);
		assert.deepEqual(nt.kind === "run" ? nt.entry : undefined, {
			keys: ["n", "t"],
			label: "note checkbox",
			resolved: { kind: "editor", action: "checkbox" },
		});
		const cP = leaderStep(table, ["c", "P"]);
		assert.equal(cP.kind === "run" ? cP.entry.label : undefined, "toggle preview");
		assert.equal(leaderStep(table, ["x"]).kind, "none", "a map to plain keys is Vim's alone");
	});

	it("names Space the leader unless the vimrc sets one, and reads keys as Vim spells them", () => {
		assert.equal(leaderOf(readVimrc(""), "vimrc"), SPACE);
		assert.equal(leaderOf(readVimrc("let mapleader = ','"), "vimrc"), ",");
		assert.deepEqual(keyTokens("c<C-x>P"), ["c", "<C-x>", "P"]);
	});

	it("takes the Local leader setting's key over the vimrc's, with the vimrc's maps under that key", () => {
		const vimrc = readVimrc("let mapleader = ','\nexmap links obcommand outline:open\nnmap \\h :links<CR>");
		assert.equal(leaderOf(vimrc, "space"), SPACE);
		assert.equal(leaderOf(vimrc, "\\"), "\\");
		assert.equal(leaderStep(leaderTable(vimrc, "\\"), ["h"]).kind, "run");
		assert.equal(leaderStep(leaderTable(vimrc, ","), ["h"]).kind, "none");
	});
});
