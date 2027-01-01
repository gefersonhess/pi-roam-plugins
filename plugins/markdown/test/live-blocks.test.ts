import assert from "node:assert/strict";
import { test } from "node:test";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { ensureSyntaxTree } from "@codemirror/language";
import { EditorState, type TransactionSpec } from "@codemirror/state";
import { blocksOf, drawnBlocks, heightOf, isRevealed, liveBlocks, stopAtBlock } from "../live-blocks.ts";
import { LIVE_HOST } from "../live-shared.ts";

/** `doc` in a state that reads it as the editor does, parsed whole, the cursor at `at`. */
function stateOf(doc: string, at = 0, pictures = true): EditorState {
	const state = EditorState.create({
		doc,
		selection: { anchor: at },
		extensions: [
			markdown({ base: markdownLanguage, addKeymap: false, completeHTMLTags: false }),
			LIVE_HOST.of({
				pictureUrl: (path) => (pictures ? `https://pictures.test/${path}` : undefined),
				follow: () => {},
			}),
		],
	});
	ensureSyntaxTree(state, state.doc.length, 5000);
	return state;
}

const note = [
	"---",
	"title: A",
	"---",
	"# Title",
	"",
	"| a | b |",
	"| - | - |",
	"| 1 | 2 |",
	"",
	"```ts",
	"const a = 1;",
	"```",
	"",
	"```mermaid",
	"graph TD; A-->B",
	"```",
	"",
	"```jira",
	"h1. Jira",
	"```",
	"",
	"```math",
	"x^2",
	"```",
	"",
	"$$",
	"a + b",
	"$$",
	"",
	"$$c$$",
	"",
	"<div>",
	"html",
	"</div>",
	"",
	"![a cat](images/cat.png)",
	"",
	"![[dog.webp|300]]",
	"",
	"Text with ![inline](x.png) in it.",
	"",
	"![[Another note]]",
	"",
	"> | q | r |",
	"> | - | - |",
	"",
	"    indented code",
	"    ![not](a.png)",
	"",
	"End.",
].join("\n");

test("the blocks of a note, whole lines each", () => {
	const state = stateOf(note);
	const found = blocksOf(state);
	assert.deepEqual(
		found.map(({ kind, source }) => [kind, source]),
		[
			["table", "| a | b |\n| - | - |\n| 1 | 2 |"],
			["code", "```ts\nconst a = 1;\n```"],
			["diagram", "```mermaid\ngraph TD; A-->B\n```"],
			["jira", "```jira\nh1. Jira\n```"],
			["math", "```math\nx^2\n```"],
			["math", "$$\na + b\n$$"],
			["math", "$$c$$"],
			["html", "<div>\nhtml\n</div>"],
			["picture", "![a cat](images/cat.png)"],
			["picture", "![[dog.webp|300]]"],
		],
	);
	for (const block of found) {
		assert.equal(state.doc.sliceString(block.from, block.to), block.source);
		assert.equal(state.doc.lineAt(block.from).from, block.from);
		assert.equal(state.doc.lineAt(block.to).to, block.to);
		assert.ok(heightOf(block) > 0);
	}
	assert.deepEqual(found[8]?.picture, { path: "images/cat.png", alt: "a cat" });
	assert.deepEqual(found[9]?.picture, { path: "dog.webp", alt: "" });
	assert.equal(found[1]?.language, "ts");
});

test("a block touched by the selection shows as written", () => {
	const table = note.indexOf("| a |");
	const end = note.indexOf("| 2 |") + 5;
	const kinds = (at: number) => drawnBlocks(stateOf(note, at)).map((block) => block.kind);
	assert.equal(kinds(0).length, 10);
	// On its first line, its last line's end, inside it: written; the line above or below: drawn.
	for (const at of [table, end, table + 12]) assert.ok(!kinds(at).includes("table"), String(at));
	for (const at of [table - 1, end + 1]) assert.ok(kinds(at).includes("table"), String(at));
	const state = stateOf(note, note.indexOf("a + b"));
	const formula = blocksOf(state).find((block) => block.source.startsWith("$$\n"));
	assert.ok(formula !== undefined && isRevealed(state, formula));
});

test("a selection across blocks shows each as written", () => {
	const state = stateOf(note).update({
		selection: { anchor: note.indexOf("| a |"), head: note.indexOf("graph") },
	}).state;
	assert.deepEqual(
		drawnBlocks(state)
			.slice(0, 2)
			.map((block) => block.kind),
		["jira", "math"],
	);
});

test("pictures the page can't show stay as written", () => {
	const kinds = drawnBlocks(stateOf(note, 0, false)).map((block) => block.kind);
	assert.ok(!kinds.includes("picture"));
	assert.equal(kinds.length, 8);
});

test("an open fence and a lone $$ are not blocks until they close", () => {
	assert.deepEqual(
		blocksOf(stateOf("Text\n\n$$\na + b\n\nMore")).map((block) => block.kind),
		[],
	);
	const open = blocksOf(stateOf("Text\n\n```ts\nconst a = 1;\n"));
	// An unclosed fence runs to the end, as the preview draws it.
	assert.deepEqual(
		open.map((block) => [block.kind, block.source]),
		[["code", "```ts\nconst a = 1;"]],
	);
});

test("nothing in the frontmatter is a block", () => {
	assert.deepEqual(blocksOf(stateOf("---\nnote: |\n  ```\n  code\n  ```\n---\n\nText")), []);
});

test("a key move over a drawn block stops on it", () => {
	const doc = "Above\n\n| a | b |\n| - | - |\n| 1 | 2 |\n\nBelow";
	const table = doc.indexOf("| a");
	const lastRow = doc.indexOf("| 1");
	// The blank lines beside the table.
	const over = table - 1;
	const under = doc.indexOf("\n\nBelow") + 1;
	const at = (anchor: number) => {
		const state = EditorState.create({
			doc,
			selection: { anchor },
			extensions: [markdown({ base: markdownLanguage, addKeymap: false, completeHTMLTags: false }), liveBlocks],
		});
		ensureSyntaxTree(state, state.doc.length, 5000);
		return state;
	};
	const head = (state: EditorState, spec: TransactionSpec) => state.update(spec).state.selection.main.head;
	// Down from the line above to the line below: on the table's first line; up: on its last.
	assert.equal(head(at(over), { selection: { anchor: under } }), table);
	assert.equal(head(at(under), { selection: { anchor: over } }), lastRow);
	assert.equal(stopAtBlock(at(over), over, under), table);
	// Presses, moves further, and selections being made land where they go.
	assert.equal(head(at(over), { selection: { anchor: under }, userEvent: "select.pointer" }), under);
	const below = doc.indexOf("Below");
	assert.equal(head(at(over), { selection: { anchor: below } }), below);
	assert.equal(head(at(over), { selection: { anchor: over, head: under } }), under);
});
