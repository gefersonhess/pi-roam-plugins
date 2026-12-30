import assert from "node:assert/strict";
import { test } from "node:test";
import { headingsOf, sectionMoved, withoutFrontmatter } from "../outline.ts";

const note =
	"---\ntitle: A\ntags: [x]\n---\n\n# Title\n\n## One\n\nText.\n\n```sh\n# not a heading\n```\n\n## Two\n\nMore.\n";

test("headings skip the frontmatter and code blocks", () => {
	assert.deepEqual(
		headingsOf(note).map(({ level, words, start }) => [level, words, start]),
		[
			[1, "Title", 0],
			[2, "One", 1],
			[2, "Two", 2],
		],
	);
	const [, one] = headingsOf(note);
	assert.equal(note.slice(one?.at, (one?.at ?? 0) + 6), "## One");
});

test("a section moves past its neighbour, with what is under it", () => {
	const edit = sectionMoved(note, 2, -1);
	assert.ok(edit);
	const moved = note.slice(0, edit.start) + edit.text + note.slice(edit.end);
	assert.deepEqual(
		headingsOf(moved).map(({ words }) => words),
		["Title", "Two", "One"],
	);
	assert.match(moved, /## Two\n\nMore\.\n\n## One\n\nText\./);
});

test("the preview leaves the frontmatter out", () => {
	assert.equal(withoutFrontmatter(note).startsWith("\n# Title"), true);
	assert.equal(withoutFrontmatter("# No front\n"), "# No front\n");
});
