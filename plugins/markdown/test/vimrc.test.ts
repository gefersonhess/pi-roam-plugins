import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { resolve } from "../actions.ts";
import { checkboxToggled, linkAt, stampAt } from "../note-edits.ts";
import { readVimrc } from "../vimrc.ts";

const obsidian = readFileSync(new URL("./obsidian.vimrc", import.meta.url), "utf8");

test("an Obsidian vimrc: leader, options, maps and ex commands", () => {
	const read = readVimrc(obsidian);
	assert.equal(read.leader, "<Space>");
	assert.deepEqual(read.options, {
		number: true,
		relativenumber: true,
		cursorline: true,
		scrolloff: 5,
		clipboard: true,
	});
	assert.deepEqual(read.maps[0], { mode: "normal", keys: "j", to: "gj", again: true });
	assert.ok(read.maps.some((map) => map.keys === "\\t" && map.to === ":note_checkbox<CR>"));
	assert.deepEqual(read.unmaps, [{ mode: "all", keys: "<Space>" }]);
	// Global maps are the Vim plugin's: left out, each with why.
	assert.ok(
		read.skipped.every(({ text }) => /^g(map|whichkeygroup)\b/.test(text)),
		JSON.stringify(read.skipped),
	);
	const byName = new Map(read.exmaps.map(({ name, action }) => [name, resolve(action)]));
	assert.deepEqual(byName.get("note_checkbox"), { kind: "editor", action: "checkbox" });
	assert.deepEqual(byName.get("palette"), { kind: "pi", commands: ["pi.commands.open"] });
	assert.equal(byName.get("note_backlinks")?.kind, "none");
});

test("<leader> takes the leader, and unknown lines say why", () => {
	const read = readVimrc('let mapleader = ","\nnnoremap <leader>w :w<CR>\nset wrap\nfoo bar\n');
	assert.deepEqual(read.maps, [{ mode: "normal", keys: ",w", to: ":w<CR>", again: false }]);
	assert.deepEqual(
		read.skipped.map(({ line }) => line),
		[3, 4],
	);
});

test("the link at the cursor", () => {
	const line = "See [[tasks/a-task|the task]] and [docs](notes/b%20c.md#x) or https://example.com/x.";
	assert.equal(linkAt(line, 8), "tasks/a-task");
	assert.equal(linkAt(line, 37), "notes/b c.md");
	assert.equal(linkAt(line, 70), "https://example.com/x.");
	assert.equal(linkAt(line, 2), undefined);
});

test("a checklist box toggles, and a line becomes an item", () => {
	assert.equal(checkboxToggled("- [ ] Do it"), "- [x] Do it");
	assert.equal(checkboxToggled("  - [x] Done"), "  - [ ] Done");
	assert.equal(checkboxToggled("- A thing"), "- [ ] A thing");
	assert.equal(checkboxToggled("Plain"), "- [ ] Plain");
});

test("Templater's date and time", () => {
	const date = new Date(2026, 11, 30, 9, 5);
	assert.equal(stampAt(date, false), "2026-12-30");
	assert.equal(stampAt(date, true), "2026-12-30 09:05");
});
