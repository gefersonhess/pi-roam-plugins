import assert from "node:assert/strict";
import { test } from "node:test";
import { merge3 } from "../merge.ts";
import { stampOf } from "../stamp.ts";
import { whereIn } from "../where.ts";

const base = "# Title\n\nOne.\n\nTwo.\n\nThree.\n";

test("changes to different lines both land", () => {
	const ours = base.replace("One.", "One, typed.");
	const theirs = base.replace("Three.", "Three, from Neovim.");
	assert.deepEqual(merge3(base, ours, theirs), {
		text: "# Title\n\nOne, typed.\n\nTwo.\n\nThree, from Neovim.\n",
		conflicts: 0,
	});
});

test("the same change on both sides is no conflict", () => {
	const both = base.replace("Two.", "Two!");
	assert.deepEqual(merge3(base, both, both), { text: both, conflicts: 0 });
});

test("one side unchanged takes the other", () => {
	const theirs = `${base}Four.\n`;
	assert.equal(merge3(base, base, theirs).text, theirs);
	assert.equal(merge3(base, theirs, base).text, theirs);
});

test("both changing the same line keeps the person's and counts it", () => {
	const ours = base.replace("Two.", "Two, mine.");
	const theirs = base.replace("Two.", "Two, theirs.");
	assert.deepEqual(merge3(base, ours, theirs), { text: ours, conflicts: 1 });
});

test("lines added at the end and edited at the start both land", () => {
	const ours = base.replace("# Title", "# A title");
	const theirs = `${base}\nFour.\n`;
	assert.equal(merge3(base, ours, theirs).text, `${ours}\nFour.\n`);
});

test("a stamp follows the text", () => {
	assert.equal(stampOf(base), stampOf(`${base}`));
	assert.notEqual(stampOf(base), stampOf(base.replace("One", "one")));
});

test("the File pane's machine and session are read off the address", () => {
	const address = "/w/root/personal/s1/-/~side/pi.files.file/m1/Users/me/notes/a%20b.md";
	assert.deepEqual(whereIn(address, "/Users/me/notes/a b.md"), { workspace: "s1", machine: "m1" });
	assert.equal(whereIn(address, "/Users/me/notes/other.md"), undefined);
	assert.equal(whereIn("/w/root/s1", "/x.md"), undefined);
});
