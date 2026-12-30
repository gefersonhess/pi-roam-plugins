import assert from "node:assert/strict";
import { test } from "node:test";
import { EditorState } from "@codemirror/state";
import { countsOf, paragraphAt } from "../writing-modes.ts";

test("words leave out the frontmatter, code and marks", () => {
	const note =
		"---\ntitle: A long title here\n---\n# Two words\n\nSee [the link](x.md) and **bold** text.\n\n```sh\necho not counted\n```\n";
	assert.deepEqual(countsOf(note), { words: 8, minutes: 1 });
	assert.deepEqual(countsOf(""), { words: 0, minutes: 0 });
	assert.equal(countsOf("word ".repeat(690)).minutes, 3);
});

test("the cursor's paragraph", () => {
	const doc = "One\ntwo\n\nThree\nfour\nfive\n\nsix";
	const at = (offset: number) => paragraphAt(EditorState.create({ doc, selection: { anchor: offset } }));
	assert.deepEqual(at(doc.indexOf("four")), { first: 4, last: 6 });
	assert.deepEqual(at(0), { first: 1, last: 2 });
	assert.deepEqual(at(doc.indexOf("\n\nThree") + 1), { first: 3, last: 3 });
});
