import assert from "node:assert/strict";
import { test } from "node:test";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { ensureSyntaxTree } from "@codemirror/language";
import { EditorSelection, EditorState } from "@codemirror/state";
import { CALLOUT, type InlineRanges, inlineRanges } from "../live-inline.ts";
import { LIVE } from "../live-shared.ts";

/** A state of `doc` with the cursor at `cursor` (the end, where none), its tree parsed whole. */
function stateOf(doc: string, cursor = doc.length): EditorState {
	const state = EditorState.create({
		doc,
		selection: EditorSelection.cursor(cursor),
		extensions: markdown({ base: markdownLanguage }),
	});
	ensureSyntaxTree(state, doc.length, 5000);
	return state;
}

function drawnOf(doc: string, cursor?: number): { state: EditorState; drawn: InlineRanges } {
	const state = stateOf(doc, cursor);
	return { state, drawn: inlineRanges(state, 0, state.doc.length) };
}

/** The text as Live shows it: hidden ranges gone, widgets as `•`/`◦` (bullets), `☐`/`☑` (boxes), `——` (a rule). */
function seen(doc: string, cursor?: number): string {
	const { drawn } = drawnOf(doc, cursor);
	const cuts = [
		...drawn.hide.map((range) => ({ ...range, put: "" })),
		...drawn.widgets.map((widget) => ({
			from: widget.from,
			to: widget.to,
			put:
				widget.kind === "bullet"
					? widget.depth === 0
						? "•"
						: "◦"
					: widget.kind === "checkbox"
						? widget.checked
							? "☑"
							: "☐"
						: "——",
		})),
	].sort((a, b) => b.from - a.from);
	let text = doc;
	for (const cut of cuts) text = text.slice(0, cut.from) + cut.put + text.slice(cut.to);
	return text;
}

/** The texts given `className`. */
function marked(doc: string, className: string, cursor?: number): string[] {
	return drawnOf(doc, cursor)
		.drawn.marks.filter((mark) => mark.className === className)
		.map((mark) => doc.slice(mark.from, mark.to));
}

/** The classes of each line, by line number. */
function lineClassesOf(doc: string, cursor?: number): Record<number, string[]> {
	const { state, drawn } = drawnOf(doc, cursor);
	const lines: Record<number, string[]> = {};
	for (const { at, className } of drawn.lineClasses) {
		const number = state.doc.lineAt(at).number;
		lines[number] ??= [];
		lines[number].push(className);
	}
	return lines;
}

const AWAY = "\n\nelsewhere";

test("a heading's marks are hidden, its line sized by its level", () => {
	assert.equal(seen(`# Title${AWAY}`), `Title${AWAY}`);
	assert.equal(seen(`### Three ##${AWAY}`), `Three${AWAY}`);
	assert.deepEqual(lineClassesOf(`## Two${AWAY}`)[1], [LIVE.heading(2)]);
	// Setext: the underline hidden, the words' line sized.
	assert.equal(seen(`Title\n===${AWAY}`), `Title\n${AWAY}`);
	assert.deepEqual(lineClassesOf(`Title\n---${AWAY}`)[1], [LIVE.heading(2)]);
});

test("the line the cursor is on shows its marks, and keeps its look", () => {
	const doc = "# Title **bold**\n\n**other**";
	assert.equal(seen(doc, 3), "# Title **bold**\n\nother");
	assert.deepEqual(lineClassesOf(doc, 3)[1], [LIVE.heading(1)]);
	assert.equal(seen(doc, 0), "# Title **bold**\n\nother");
	assert.equal(seen(doc, doc.length), "Title bold\n\n**other**");
});

test("every line a selection spans shows as written", () => {
	const doc = "*a*\n*b*\n*c*";
	const state = EditorState.create({
		doc,
		selection: EditorSelection.range(1, 5),
		extensions: markdown({ base: markdownLanguage }),
	});
	ensureSyntaxTree(state, doc.length, 5000);
	const { hide } = inlineRanges(state, 0, doc.length);
	assert.deepEqual(
		hide.map(({ from }) => state.doc.lineAt(from).number),
		[3, 3],
	);
});

test("emphasis, strong, strikethrough, inline code and escapes lose their marks", () => {
	assert.equal(
		seen(`Some *em* and **strong**, ~~gone~~, \`code\`, \\*star\\*.${AWAY}`),
		`Some em and strong, gone, code, *star*.${AWAY}`,
	);
	assert.equal(seen(`__a__ _b_${AWAY}`), `a b${AWAY}`);
});

test("highlights lose their marks and are marked", () => {
	const doc = `A ==bright== word, a == b == c${AWAY}`;
	assert.equal(seen(doc), `A bright word, a == b == c${AWAY}`);
	assert.deepEqual(marked(doc, LIVE.highlight), ["bright"]);
});

test("a link shows its text as a link, and says where it goes", () => {
	const doc = `See [the docs](https://example.com/a "Title") now${AWAY}`;
	assert.equal(seen(doc), `See the docs now${AWAY}`);
	const { drawn } = drawnOf(doc);
	assert.deepEqual(
		drawn.marks.map(({ className, link }) => [className, link]),
		[[LIVE.link, "https://example.com/a"]],
	);
	// A note's path, as `gd` reads it.
	assert.deepEqual(
		drawnOf(`[x](notes/My%20note.md)${AWAY}`).drawn.marks.map(({ link }) => link),
		["notes/My note.md"],
	);
	// Revealed on the cursor's line, the link's look kept.
	assert.equal(seen(doc, 2), doc);
	assert.deepEqual(marked(doc, LIVE.link, 2), ["the docs"]);
});

test("link text keeps its own marks hidden", () => {
	assert.equal(seen(`[**big**](https://x.org)${AWAY}`), `big${AWAY}`);
});

test("reference links, empty links and pictures are left as written", () => {
	assert.equal(
		seen(`[a][ref] and [](https://x.org) and ![alt](a.png)${AWAY}`),
		`[a][ref] and [](https://x.org) and ![alt](a.png)${AWAY}`,
	);
});

test("autolinks lose their brackets; bare addresses look like links", () => {
	const doc = `Go <https://a.org> or https://b.org/x${AWAY}`;
	assert.equal(seen(doc), `Go https://a.org or https://b.org/x${AWAY}`);
	const { drawn } = drawnOf(doc);
	assert.deepEqual(
		drawn.marks.map(({ className, link }) => [className, link]),
		[
			[LIVE.link, "https://a.org"],
			[LIVE.link, "https://b.org/x"],
		],
	);
});

test("wikilinks show their alias or their name", () => {
	const doc = `[[Note]], [[Other|shown]], [[Deep#Part]], ![[pic.png]]${AWAY}`;
	assert.equal(seen(doc), `Note, shown, Deep#Part, ![[pic.png]]${AWAY}`);
	const { drawn } = drawnOf(doc);
	assert.deepEqual(
		drawn.marks.filter(({ className }) => className === LIVE.link).map(({ link }) => link),
		["Note", "Other", "Deep"],
	);
	assert.equal(seen(doc, 0), doc);
});

test("tags look like tags, not headings or numbers", () => {
	const doc = `# Head #inhead\n\nA #tag, #nested/tag and #123 but not a#b${AWAY}`;
	assert.deepEqual(marked(doc, LIVE.tag), ["#inhead", "#tag", "#nested/tag"]);
	// A tag keeps its look on the cursor's line.
	assert.deepEqual(marked("#tag", LIVE.tag, 0), ["#tag"]);
});

test("bullets are drawn by depth; ordered numbers stay", () => {
	const doc = `- one\n  - two\n    * three\n1. first${AWAY}`;
	assert.equal(seen(doc), `• one\n  ◦ two\n    ◦ three\n1. first${AWAY}`);
	const { drawn } = drawnOf(doc);
	assert.deepEqual(
		drawn.widgets.map((widget) => (widget.kind === "bullet" ? widget.depth : -1)),
		[0, 1, 2],
	);
});

test("tasks are drawn as checkboxes, their bullet hidden", () => {
	const doc = `- [ ] todo\n- [x] done\n1. [X] numbered${AWAY}`;
	assert.equal(seen(doc), `☐ todo\n☑ done\n1. ☑ numbered${AWAY}`);
	const { drawn } = drawnOf(doc);
	const boxes = drawn.widgets.filter((widget) => widget.kind === "checkbox");
	assert.deepEqual(
		boxes.map(({ from, to }) => doc.slice(from, to)),
		["[ ]", "[x]", "[X]"],
	);
});

test("a list's marks show as written only while the selection touches them", () => {
	const doc = "- [ ] todo\n- item";
	// On the words: still drawn.
	assert.equal(seen(doc, 8), "☐ todo\n• item");
	// On the marks: as written.
	assert.equal(seen(doc, 0), "- [ ] todo\n• item");
	assert.equal(seen(doc, 12), "☐ todo\n- item");
});

test("quotes lose their marks; their lines are marked", () => {
	const doc = `> one\n> two\n>> deep${AWAY}`;
	assert.equal(seen(doc), `one\ntwo\ndeep${AWAY}`);
	const lines = lineClassesOf(doc);
	assert.deepEqual([lines[1], lines[2], lines[3]], [[LIVE.quote], [LIVE.quote], [LIVE.quote]]);
});

test("callouts show their kind as a label and their title", () => {
	const doc = `> [!warning]- Mind this\n> body${AWAY}`;
	assert.equal(seen(doc), `warning Mind this\nbody${AWAY}`);
	assert.deepEqual(marked(doc, CALLOUT.kind), ["warning"]);
	assert.deepEqual(marked(doc, CALLOUT.title), ["Mind this"]);
	const { drawn } = drawnOf(doc);
	assert.deepEqual(
		drawn.lineClasses.filter(({ className }) => className === CALLOUT.line).map(({ callout }) => callout),
		["warning", "warning"],
	);
});

test("a rule is drawn as a line, as written under the cursor", () => {
	const doc = `Text\n\n***\n\n___${AWAY}`;
	assert.equal(seen(doc), `Text\n\n——\n\n——${AWAY}`);
	assert.equal(seen(doc, 7), `Text\n\n***\n\n——${AWAY}`);
});

test("nothing is drawn in code, the frontmatter or HTML", () => {
	const doc = [
		"---",
		"title: **x**",
		"tags: [a]",
		"---",
		"```md",
		"# not a heading **x** [[no]] ==no== #no",
		"- [ ] no",
		"```",
		"",
		"    **indented code**",
		"",
		"<div>",
		"**no** [[no]]",
		"</div>",
		"",
		"`==no== #no [[no]]`",
		"",
		"**yes**",
	].join("\n");
	const shown = seen(doc, 0);
	// Inline code loses its backticks only.
	assert.equal(shown, doc.replace("**yes**", "yes").replace("`==no== #no [[no]]`", "==no== #no [[no]]"));
	assert.deepEqual(marked(doc, LIVE.tag, 0), []);
	assert.deepEqual(lineClassesOf(doc, 0), {});
});

test("only the lines asked for are drawn", () => {
	const doc = "*a*\n*b*\n*c*\n*d*";
	const state = stateOf(doc, 0);
	const { hide } = inlineRanges(state, state.doc.line(2).from, state.doc.line(3).to);
	assert.deepEqual(
		hide.map(({ from }) => state.doc.lineAt(from).number),
		[2, 2, 3, 3],
	);
});
