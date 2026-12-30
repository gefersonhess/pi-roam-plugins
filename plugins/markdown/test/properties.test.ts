import assert from "node:assert/strict";
import { test } from "node:test";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { codeFolding, foldable, foldEffect, foldedRanges } from "@codemirror/language";
import { Compartment, EditorSelection, EditorState } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { frontmatterOf, isChip, propertiesOf, toneOf } from "../properties.ts";
import { PROPERTIES } from "../properties-view.ts";

const note = [
	"---",
	"title: Implement rotation of bootstrap keys",
	"type: task",
	"status: in-progress",
	"priority: high",
	"dateCreated: 2026-12-23",
	"tags:",
	"  - task",
	"  - cmk",
	"---",
	"",
	"# Title",
	"",
	"Text.",
	"",
].join("\n");

const propertiesIn = (text: string) => {
	const frontmatter = frontmatterOf(text);
	return frontmatter === undefined ? undefined : propertiesOf(frontmatter);
};

test("the frontmatter is found from its first line to its closing line", () => {
	const frontmatter = frontmatterOf(note);
	assert.ok(frontmatter);
	assert.equal(frontmatter.from, 0);
	assert.equal(note.slice(frontmatter.to - 3, frontmatter.to), "---");
	assert.equal(note[frontmatter.to], "\n");
	assert.equal(note.slice(frontmatter.body, frontmatter.body + 8), "\n# Title");
	assert.equal(frontmatter.yaml.startsWith("title:"), true);
	assert.equal(frontmatterOf("# No front\n---\na: 1\n---\n"), undefined);
	assert.equal(frontmatterOf("---\na: 1\n"), undefined);
	assert.equal(frontmatterOf("---\na: 1\n...")?.body, 12);
});

test("properties keep their order, with lists as items and dates as written", () => {
	const properties = propertiesIn(note);
	assert.deepEqual(
		properties?.map(({ key, value }) => [key, value]),
		[
			["title", { kind: "text", text: "Implement rotation of bootstrap keys" }],
			["type", { kind: "text", text: "task" }],
			["status", { kind: "text", text: "in-progress" }],
			["priority", { kind: "text", text: "high" }],
			["dateCreated", { kind: "text", text: "2026-12-23" }],
			["tags", { kind: "list", items: ["task", "cmk"] }],
		],
	);
	// Each points at its key's line.
	for (const { key, at } of properties ?? []) assert.equal(note.slice(at, at + key.length + 1), `${key}:`);
});

test("inline lists, quoted strings, empty values, numbers and maps", () => {
	const properties = propertiesIn(
		'---\ntags: [task, cmk]\nname: "A: quoted"\nempty:\nnone: []\ncount: 3\nmeta: {a: 1}\n---\n',
	);
	assert.deepEqual(
		properties?.map(({ value }) => value),
		[
			{ kind: "list", items: ["task", "cmk"] },
			{ kind: "text", text: "A: quoted" },
			{ kind: "empty" },
			{ kind: "list", items: [] },
			{ kind: "text", text: "3" },
			{ kind: "text", text: "{ a: 1 }" },
		],
	);
});

test("YAML that doesn't parse, or isn't a map, has no properties", () => {
	assert.equal(propertiesIn("---\ntitle: [unclosed\n---\n"), undefined);
	assert.equal(propertiesIn("---\na: 1\na: 2\n---\n"), undefined);
	assert.equal(propertiesIn("---\n- a\n- b\n---\n"), undefined);
	assert.equal(propertiesIn("---\njust words\n---\n"), undefined);
	assert.deepEqual(propertiesIn("---\n\n---\n"), []);
});

test("a task's status and priority are chips with a tone; other values are plain", () => {
	assert.equal(isChip("status"), true);
	assert.equal(isChip("Priority"), true);
	assert.equal(isChip("title"), false);
	assert.equal(toneOf("status", "done"), "positive");
	assert.equal(toneOf("status", "blocked"), "negative");
	assert.equal(toneOf("priority", "high"), "negative");
	assert.equal(toneOf("status", "someday"), "plain");
	assert.equal(toneOf("tags", "done"), "plain");
});

/** The block widgets `state` draws. */
const widgetsIn = (state: EditorState) => {
	const found: { from: number; to: number }[] = [];
	for (const source of state.facet(EditorView.decorations))
		if (typeof source !== "function")
			source.between(0, state.doc.length, (from, to, decoration) => {
				if (decoration.spec.block === true) found.push({ from, to });
			});
	return found;
};

const stateOf = (doc: string, anchor: number) =>
	EditorState.create({
		doc,
		selection: { anchor },
		extensions: [markdown({ base: markdownLanguage }), codeFolding(), PROPERTIES],
	});

test("the table shows while the cursor is below the frontmatter, the YAML while it is in it", () => {
	const frontmatter = frontmatterOf(note);
	assert.ok(frontmatter);
	const below = stateOf(note, frontmatter.body);
	assert.deepEqual(widgetsIn(below), [{ from: 0, to: frontmatter.to }]);
	const into = below.update({ selection: { anchor: 20 } }).state;
	assert.deepEqual(widgetsIn(into), []);
	const selected = below.update({ selection: EditorSelection.single(frontmatter.body + 3, frontmatter.to) }).state;
	assert.deepEqual(widgetsIn(selected), []);
	const back = into.update({ selection: { anchor: note.length } }).state;
	assert.equal(widgetsIn(back).length, 1);
	// The text stays as it is.
	assert.equal(back.doc.toString(), note);
});

test("YAML that doesn't parse shows as it is", () => {
	const broken = "---\ntitle: [unclosed\n---\n\nText.\n";
	assert.deepEqual(widgetsIn(stateOf(broken, broken.length)), []);
});

test("folds don't start in the frontmatter", () => {
	const doc = `${note}## Two\n\nMore.\n`;
	const state = stateOf(doc, doc.length);
	// Markdown reads the YAML's lines as a heading, which folds.
	const inside = foldable(state, 4, doc.indexOf("\n", 4));
	assert.ok(inside);
	const heading = doc.indexOf("# Title");
	const below = foldable(state, heading, doc.indexOf("\n", heading));
	assert.ok(below);
	const folded = state.update({ effects: [foldEffect.of(inside), foldEffect.of(below)] }).state;
	const ranges: number[] = [];
	foldedRanges(folded).between(0, doc.length, (from) => {
		ranges.push(from);
	});
	assert.deepEqual(ranges, [below.from]);
});

test("the table is drawn again, not editable, when the editor turns read only", () => {
	const writable = new Compartment();
	const state = EditorState.create({
		doc: note,
		selection: { anchor: note.length },
		extensions: [markdown({ base: markdownLanguage }), PROPERTIES, writable.of(EditorState.readOnly.of(false))],
	});
	const readOnlyOf = (each: EditorState) => {
		const found: unknown[] = [];
		for (const source of each.facet(EditorView.decorations))
			if (typeof source !== "function")
				source.between(0, each.doc.length, (_from, _to, decoration) => {
					if (decoration.spec.block === true)
						found.push((decoration.spec.widget as { readOnly: boolean }).readOnly);
				});
		return found;
	};
	assert.deepEqual(readOnlyOf(state), [false]);
	const turned = state.update({ effects: writable.reconfigure(EditorState.readOnly.of(true)) }).state;
	assert.deepEqual(readOnlyOf(turned), [true]);
});
