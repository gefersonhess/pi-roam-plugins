import assert from "node:assert/strict";
import { test } from "node:test";
import { parse } from "yaml";
import { addListItem, applied, type Change, editingsOf, removeListItem, setValue } from "../property-edits.ts";

const yaml = [
	"# A task",
	"title: Implement rotation # why",
	"status: in-progress",
	"priority: 'high'",
	'quoted: "two words"',
	"done: false",
	"due: 2026-12-23",
	'dueQuoted: "2026-12-24"',
	"count: 3",
	"empty:",
	"tags:",
	"  - task",
	"  # between",
	"  - cmk # last",
	"inline: [a, b, c]",
	"none: []",
	"aliases:",
	"block: |",
	"  two",
	"  lines",
	"meta: {a: 1}",
	"tagged: !!str 3",
	"",
].join("\n");

/** `change` made to `yaml`, checked to change only the lines it means to. */
const after = (change: Change | undefined, text = yaml) => {
	assert.ok(change, "a change");
	return applied(text, change);
};

/** The lines of `next` that differ from `text`'s, as [before, after]. */
const changedLines = (text: string, next: string) => {
	const was = text.split("\n");
	const now = next.split("\n");
	assert.equal(now.length, was.length, "the same number of lines");
	return was.flatMap((line, index) => (line === now[index] ? [] : [[line, now[index]]]));
};

test("each property says how it is edited", () => {
	const editings = editingsOf(yaml);
	assert.deepEqual(editings.get("title"), { kind: "text", text: "Implement rotation" });
	assert.deepEqual(editings.get("status"), {
		kind: "choice",
		value: "in-progress",
		choices: ["open", "in-progress", "waiting", "blocked", "done", "cancelled"],
	});
	assert.deepEqual(editings.get("priority"), {
		kind: "choice",
		value: "high",
		choices: ["high", "medium", "low", "none"],
	});
	assert.deepEqual(editings.get("done"), { kind: "check", checked: false });
	assert.deepEqual(editings.get("due"), { kind: "date", date: "2026-12-23" });
	assert.deepEqual(editings.get("dueQuoted"), { kind: "date", date: "2026-12-24" });
	assert.deepEqual(editings.get("count"), { kind: "text", text: "3" });
	assert.deepEqual(editings.get("empty"), { kind: "text", text: "" });
	assert.deepEqual(editings.get("tags"), { kind: "list", items: ["task", "cmk"] });
	assert.deepEqual(editings.get("inline"), { kind: "list", items: ["a", "b", "c"] });
	assert.deepEqual(editings.get("none"), { kind: "list", items: [] });
	assert.deepEqual(editings.get("aliases"), { kind: "list", items: [] });
	assert.deepEqual(editings.get("block"), { kind: "none" });
	assert.deepEqual(editings.get("meta"), { kind: "none" });
	assert.deepEqual(editings.get("tagged"), { kind: "none" });
	assert.deepEqual(editingsOf("status: someday\n").get("status"), {
		kind: "choice",
		value: "someday",
		choices: ["open", "in-progress", "waiting", "blocked", "done", "cancelled", "someday"],
	});
	assert.equal(editingsOf("a: [unclosed\n").size, 0);
});

test("a value set changes only its own line, comments kept", () => {
	const next = after(setValue(yaml, "title", "Rotate the keys"));
	assert.deepEqual(changedLines(yaml, next), [["title: Implement rotation # why", "title: Rotate the keys # why"]]);
	assert.deepEqual(changedLines(yaml, after(setValue(yaml, "status", "done"))), [
		["status: in-progress", "status: done"],
	]);
	assert.deepEqual(changedLines(yaml, after(setValue(yaml, "done", "true"))), [["done: false", "done: true"]]);
	assert.deepEqual(changedLines(yaml, after(setValue(yaml, "due", "2027-01-02"))), [
		["due: 2026-12-23", "due: 2027-01-02"],
	]);
	assert.deepEqual(changedLines(yaml, after(setValue(yaml, "count", "4"))), [["count: 3", "count: 4"]]);
});

test("a value keeps the quotes it had", () => {
	assert.deepEqual(changedLines(yaml, after(setValue(yaml, "priority", "it's low"))), [
		["priority: 'high'", "priority: 'it''s low'"],
	]);
	assert.deepEqual(changedLines(yaml, after(setValue(yaml, "quoted", 'say "hi"'))), [
		['quoted: "two words"', 'quoted: "say \\"hi\\""'],
	]);
	assert.deepEqual(changedLines(yaml, after(setValue(yaml, "dueQuoted", "2027-01-01"))), [
		['dueQuoted: "2026-12-24"', 'dueQuoted: "2027-01-01"'],
	]);
});

test("a value that needs quotes gets them, and reads back as written", () => {
	for (const text of [
		"a: b",
		"a # b",
		"true",
		"42",
		"null",
		"[x]",
		"- x",
		" spaced ",
		"#tag",
		"{a}",
		"@x",
		"'x'",
		"x,y",
	]) {
		const next = after(setValue(yaml, "title", text));
		assert.equal(parse(next).title, text, text);
		assert.equal(changedLines(yaml, next).length, 1, text);
	}
	// Words that read back as themselves stay plain.
	assert.equal(after(setValue(yaml, "title", "Plain words, here")).split("\n")[1], "title: Plain words, here # why");
	// A number may stay a number; written as words, it is quoted where the value was words.
	assert.equal(parse(after(setValue(yaml, "count", "5"))).count, 5);
	assert.equal(parse(after(setValue(yaml, "title", "5"))).title, "5");
});

test("an empty value is filled, and a value emptied leaves its key", () => {
	assert.deepEqual(changedLines(yaml, after(setValue(yaml, "empty", "now"))), [["empty:", "empty: now"]]);
	assert.deepEqual(changedLines(yaml, after(setValue(yaml, "title", ""))), [
		["title: Implement rotation # why", "title: # why"],
	]);
	assert.equal(after(setValue("a: ~\n", "a", "x"), "a: ~\n"), "a: x\n");
	assert.equal(setValue(yaml, "empty", ""), undefined);
});

test("keys that aren't there are never made, nor are lists, maps or block text set", () => {
	assert.equal(setValue(yaml, "missing", "x"), undefined);
	assert.equal(addListItem(yaml, "missing", "x"), undefined);
	assert.equal(removeListItem(yaml, "missing", 0), undefined);
	assert.equal(setValue(yaml, "tags", "x"), undefined);
	assert.equal(setValue(yaml, "meta", "x"), undefined);
	assert.equal(setValue(yaml, "block", "x"), undefined);
	assert.equal(setValue(yaml, "tagged", "x"), undefined);
	assert.equal(addListItem(yaml, "title", "x"), undefined);
	assert.equal(addListItem(yaml, "empty", "x"), undefined);
	assert.equal(removeListItem(yaml, "tags", 5), undefined);
	assert.equal(setValue("a: [unclosed\n", "a", "x"), undefined);
});

test("a block list stays a block list", () => {
	const added = after(addListItem(yaml, "tags", "new one"));
	assert.equal(added, yaml.replace("  - cmk # last\n", "  - cmk # last\n  - new one\n"));
	assert.equal(after(removeListItem(yaml, "tags", 0)), yaml.replace("  - task\n", ""));
	assert.equal(after(removeListItem(yaml, "tags", 1)), yaml.replace("  - cmk # last\n", ""));
	// Its items' indent is kept.
	assert.equal(after(addListItem("tags:\n- a\n", "tags", "b"), "tags:\n- a\n"), "tags:\n- a\n- b\n");
	// An item that needs quotes in a list gets them.
	assert.equal(parse(after(addListItem(yaml, "tags", "a: b"))).tags.at(-1), "a: b");
	// The last line of the YAML, without a line end.
	assert.equal(after(removeListItem("tags:\n  - a\n  - b", "tags", 1), "tags:\n  - a\n  - b"), "tags:\n  - a");
});

test("an inline list stays inline", () => {
	assert.equal(after(addListItem(yaml, "inline", "d")), yaml.replace("[a, b, c]", "[a, b, c, d]"));
	assert.equal(after(addListItem(yaml, "inline", "x, y")), yaml.replace("[a, b, c]", '[a, b, c, "x, y"]'));
	assert.equal(after(addListItem(yaml, "none", "x")), yaml.replace("none: []", "none: [x]"));
	assert.equal(after(removeListItem(yaml, "inline", 0)), yaml.replace("[a, b, c]", "[b, c]"));
	assert.equal(after(removeListItem(yaml, "inline", 1)), yaml.replace("[a, b, c]", "[a, c]"));
	assert.equal(after(removeListItem(yaml, "inline", 2)), yaml.replace("[a, b, c]", "[a, b]"));
	assert.equal(after(removeListItem("t: [a]\n", "t", 0), "t: [a]\n"), "t: []\n");
});

test("an empty list key starts a block list", () => {
	assert.equal(
		after(addListItem(yaml, "aliases", "Rotation")),
		yaml.replace("aliases:\n", "aliases:\n  - Rotation\n"),
	);
});
