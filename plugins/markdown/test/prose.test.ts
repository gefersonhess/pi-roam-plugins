import assert from "node:assert/strict";
import { test } from "node:test";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { ensureSyntaxTree } from "@codemirror/language";
import { EditorState } from "@codemirror/state";
import { findingsIn, phraseSource, readable } from "../prose.ts";
import { findingsBetween } from "../prose-view.ts";

/** The findings of `line` as their kind and words. */
const seen = (line: string) => findingsIn(line).map(({ from, to, kind }) => [kind, line.slice(from, to)]);

test("Word-Smith's own test line: a filler and the passive", () => {
	assert.deepEqual(seen("Honestly, the old lighthouse was built very quickly whilst the harbour slept."), [
		["filler", "Honestly"],
		["passive", "was built"],
		["filler", "very"],
	]);
});

test("filler words and phrases, as whole words only", () => {
	assert.deepEqual(seen("It is kind of just fine."), [
		["filler", "kind of"],
		["filler", "just"],
	]);
	assert.deepEqual(seen("Justice was everywhere, adjustable."), []);
});

test("the passive: be or get, maybe an adverb, a participle", () => {
	assert.deepEqual(seen("The rule is often ignored."), [["passive", "is often ignored"]]);
	assert.deepEqual(seen("He got caught."), [["passive", "got caught"]]);
	assert.deepEqual(seen("The note was written by her."), [["passive", "was written"]]);
	assert.deepEqual(seen("It is red. We need speed. They were naked."), []);
});

test("a word said twice, unless it is often meant", () => {
	assert.deepEqual(seen("We went to the the shop."), [["doubled", "the the"]]);
	assert.deepEqual(seen("The The end."), [["doubled", "The The"]]);
	assert.deepEqual(seen("She had had enough, and said that that was it. Rows 1 1."), []);
});

test("clichés in the forms they are written, a cliché winning over the filler inside it", () => {
	assert.deepEqual(seen("At the end of the day, we tried."), [["cliche", "At the end of the day"]]);
	assert.deepEqual(seen("Easy come, easy go."), [["cliche", "Easy come, easy go"]]);
	assert.deepEqual(seen("He bit the bullet."), [["cliche", "bit the bullet"]]);
	assert.deepEqual(seen("A chill ran down her spine."), [["cliche", "A chill ran down her spine"]]);
	assert.deepEqual(seen("She let out a breath she didn't know she was holding."), [
		["cliche", "let out a breath she didn't know she was holding"],
	]);
	assert.deepEqual(seen("All good things come to an end."), [["cliche", "All good things come to an end"]]);
	assert.deepEqual(seen("It isn’t over, it’s never too late."), [["cliche", "it’s never too late"]]);
});

test("code, links' addresses, URLs and tags are not read", () => {
	assert.deepEqual(seen("Run `very very` and see [the docs](https://x.org/really-very) or https://very.example."), []);
	assert.deepEqual(seen("See [[the the note]] and <span title='very'>x</span>."), []);
	assert.deepEqual(seen("A [very good](x.md) link."), [["filler", "very"]]);
	assert.equal(readable("a `b` c").length, 7);
	assert.deepEqual(seen("the `x` the"), []);
});

test("a pattern's choices, optional words and any words", () => {
	const all = new RegExp(`^${phraseSource("all good things {must |}come")}$`, "i");
	assert.ok(all.test("all good things come"));
	assert.ok(all.test("all good things must come"));
	assert.ok(!all.test("all good things may come"));
	const any = new RegExp(`^${phraseSource("bite off more than {*} can chew")}$`, "i");
	assert.ok(any.test("bite off more than you can chew"));
	assert.ok(any.test("bite off more than the two of them can chew"));
});

test("a line without letters, or with none to find", () => {
	assert.deepEqual(findingsIn(""), []);
	assert.deepEqual(findingsIn("1. 2. 3."), []);
	assert.deepEqual(findingsIn("A plain line of words."), []);
});

test("in the editor, code blocks and the frontmatter are skipped, inline code too", () => {
	const doc = [
		"---",
		"title: very very",
		"---",
		"It was built very fast.",
		"```",
		"the the code",
		"```",
		"    the the indented",
		"Some `the the` code and the the end.",
	].join("\n");
	const state = EditorState.create({ doc, extensions: markdown({ base: markdownLanguage }) });
	ensureSyntaxTree(state, doc.length, 5000);
	assert.deepEqual(
		findingsBetween(state, 0, doc.length).map(({ from, to, kind }) => [kind, doc.slice(from, to)]),
		[
			["passive", "was built"],
			["filler", "very"],
			["doubled", "the the"],
		],
	);
});
