import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { type Change, changed, tableAt } from "../tables.ts";

const TABLE = "| Job | Runs |\n| --- | ---- |\n| a   | 1    |\n| b   | 2    |";

/** The text after `change` from the cell where `words` are, with what is selected. */
function after(change: Change, words: string, text = TABLE) {
	const here = tableAt(text, text.indexOf(words));
	assert.ok(here !== undefined);
	const edit = changed(here, change);
	if (edit === undefined) return undefined;
	const next = text.slice(0, edit.start) + edit.text + text.slice(edit.end);
	return { text: next, selected: next.slice(...edit.select), at: edit.select[0] };
}

describe("a table", () => {
	it("is found from any of its rows, and only with a heading and dashes", () => {
		const text = `Before.\n\n${TABLE}\n\nAfter.`;
		const here = tableAt(text, text.indexOf("2"));
		assert.deepEqual([here?.row, here?.column], [2, 1]);
		assert.equal(text.slice(here?.from, here?.to), TABLE);
		assert.equal(tableAt(text, 0), undefined);
		assert.equal(tableAt("| a | b |\n| c | d |", 3), undefined);
	});

	it("lines up, with missing cells filled in and escaped pipes left alone", () => {
		const text = "|Job|Runs|\n|:-:|--|\n|a \\| b|";
		assert.equal(after("tidy", "Runs", text)?.text, "|  Job   | Runs |\n| :----: | ---- |\n| a \\| b |      |");
	});

	it("aligns a column, and takes that back", () => {
		const right = after("alignRight", "1")!.text;
		assert.equal(right, "| Job | Runs |\n| --- | ---: |\n| a   |    1 |\n| b   |    2 |");
		assert.equal(after("alignRight", "1", right)?.text, TABLE);
	});

	it("gets and loses rows and columns", () => {
		assert.equal(after("addRow", "a ")?.text, `${TABLE.replace("| b ", "|     |      |\n| b ")}`);
		assert.match(after("addColumn", "Job")!.text, /^\| Job \| {5}\| Runs \|\n\| --- \| --- \| ---- \|/);
		assert.equal(after("removeRow", "a ")?.text, "| Job | Runs |\n| --- | ---- |\n| b   | 2    |");
		assert.equal(after("removeColumn", "1")?.text, "| Job |\n| --- |\n| a   |\n| b   |");
	});

	it("keeps its heading and its last column", () => {
		assert.equal(after("removeRow", "Job"), undefined);
		assert.equal(after("moveRowUp", "a "), undefined);
		assert.equal(after("moveRowDown", "Job"), undefined);
		assert.equal(after("removeColumn", "Job", "| Job |\n| --- |"), undefined);
	});

	it("moves rows, and columns with their alignment", () => {
		assert.equal(after("moveRowDown", "a ")?.text, "| Job | Runs |\n| --- | ---- |\n| b   | 2    |\n| a   | 1    |");
		const text = "| Job | Runs |\n| --- | ---: |\n| a   |    1 |";
		assert.equal(after("moveColumnLeft", "1", text)?.text, "| Runs | Job |\n| ---: | --- |\n|    1 | a   |");
	});

	it("steps to the next cell and selects its words, and grows at its end", () => {
		assert.equal(after("next", "Job")?.selected, "Runs");
		assert.equal(after("next", "Runs")?.selected, "a");
		assert.equal(after("previous", "a ")?.selected, "Runs");
		assert.equal(after("previous", "Job"), undefined);
		assert.equal(after("next", "2")?.text, `${TABLE}\n|     |      |`);
	});
});
