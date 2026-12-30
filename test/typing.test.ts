import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { asBlock, type Edit, led, pasted, pressed, type Selected } from "../typing.ts";

/** `|` is the caret, or each end of the selection. */
function selected(shown: string): Selected {
	const [before = "", inside, after] = shown.split("|");
	if (after === undefined) return { text: before + (inside ?? ""), start: before.length, end: before.length };
	return { text: before + inside + after, start: before.length, end: before.length + inside!.length };
}

function result(from: Selected, edit: Edit | undefined): string | undefined {
	if (edit === undefined) return undefined;
	const text = from.text.slice(0, edit.start) + edit.text + from.text.slice(edit.end);
	const [start, end] = edit.select;
	return `${text.slice(0, start)}|${start === end ? "" : `${text.slice(start, end)}|`}${text.slice(end)}`;
}

function after(shown: string, key: string, { isCommand = false, shift = false } = {}) {
	const from = selected(shown);
	return result(from, pressed(from, { key, isCommand, shift }));
}
const command = (shown: string, key: string) => after(shown, key, { isCommand: true });
const out = (shown: string) => after(shown, "Tab", { shift: true });
const paste = (shown: string, clipboard: string) => {
	const from = selected(shown);
	return result(from, pasted(from, clipboard));
};

describe("Enter in a list", () => {
	it("begins the next bullet, number or open checkbox", () => {
		assert.equal(after("- one|", "Enter"), "- one\n- |");
		assert.equal(after("  * one|", "Enter"), "  * one\n  * |");
		assert.equal(after("1) one|", "Enter"), "1) one\n2) |");
		assert.equal(after("- [x] one|", "Enter"), "- [x] one\n- [ ] |");
	});

	it("takes the words after the caret along", () => {
		assert.equal(after("- one |two\n- three", "Enter"), "- one \n- |two\n- three");
	});

	it("counts on through the items below, and keeps what they hold inside them", () => {
		assert.equal(after("1. a|\n2. b\n   - c\n3. d\n\nEnd", "Enter"), "1. a\n2. |\n3. b\n   - c\n4. d\n\nEnd");
		assert.equal(after("8. a|\n9. b\n   - c", "Enter"), "8. a\n9. |\n10. b\n    - c");
		assert.equal(after("1. a|\n1. b", "Enter"), "1. a\n2. |\n1. b");
	});

	it("leaves the list from an empty item, one level at a time", () => {
		assert.equal(after("- a\n  - b\n  - |", "Enter"), "- a\n  - b\n- |");
		assert.equal(after("- a\n- |", "Enter"), "- a\n\n|");
		assert.equal(after("- a\n- [ ] |\n\nEnd", "Enter"), "- a\n\n|\n\nEnd");
	});

	it("is only a new line elsewhere", () => {
		for (const shown of ["words|", "|- one", "-one|", "- - -|", "```\n- one|\n```", "- |one|"])
			assert.equal(after(shown, "Enter"), undefined, shown);
		assert.equal(after("- one|", "Enter", { shift: true }), undefined);
	});
});

describe("Tab in a list", () => {
	it("puts an item and what it holds inside the one above", () => {
		assert.equal(after("- a\n- b|\n  - c\n- d", "Tab"), "- a\n  - b|\n    - c\n- d");
		assert.equal(after("1. a\n2. b|\n3. c", "Tab"), "1. a\n   1. b|\n2. c");
		assert.equal(after("1. a\n   1. b\n2. c|", "Tab"), "1. a\n   1. b\n   2. c|");
	});

	it("moves every selected item", () => {
		assert.equal(after("- a\n- |b\n- c|\n- d", "Tab"), "- a\n  - |b\n  - c|\n- d");
	});

	it("leaves the field when there is no item to go inside", () => {
		for (const shown of ["words|", "- a|", "- a\n  - b|", "- a\n\nwords\n\n- b|", "```\n- a\n- b|\n```"])
			assert.equal(after(shown, "Tab"), undefined, shown);
		assert.equal(out("- a|"), undefined);
	});

	it("with Shift takes it out, and what followed it goes inside it", () => {
		assert.equal(out("- a\n  - b|\n    - c"), "- a\n- b|\n  - c");
		assert.equal(out("1. a\n   1. b|\n   2. c\n2. d"), "1. a\n2. b|\n   1. c\n3. d");
	});
});

describe("a shortcut", () => {
	it("puts bold and italic on the selected words, and takes them off", () => {
		assert.equal(command("a |word| b", "b"), "a |**word**| b");
		assert.equal(command("a |**word**| b", "b"), "a |word| b");
		assert.equal(command("a **|word|** b", "b"), "a |word| b");
		assert.equal(command("a |word| b", "i"), "a |*word*| b");
		assert.equal(command("a **|word|** b", "i"), "a **|*word*|** b");
		assert.equal(command("a ***|word|*** b", "i"), "a **|word|** b");
	});

	it("leaves the spaces around the words out", () => {
		assert.equal(command("a| word |b", "b"), "a |**word**| b");
	});

	it("makes one bold passage of words that are partly bold", () => {
		assert.equal(command("|**a** and **b**|", "b"), "|**a and b**|");
	});

	it("marks each line by itself, after its bullet", () => {
		assert.equal(command("|- a\n- [ ] b\n\nc|", "b"), "|- **a**\n- [ ] **b**\n\n**c**|");
		assert.equal(command("|- **a**\n- **b**|", "b"), "|- a\n- b|");
	});

	it("without a selection leaves the caret between the marks", () => {
		assert.equal(command("a |", "b"), "a **|**");
		assert.equal(command("a |", "k"), "a [|]()");
	});

	it("makes a link, with the caret where something is missing", () => {
		assert.equal(command("|words|", "k"), "[words](|)");
		assert.equal(command("|https://example.com|", "k"), "[|](https://example.com)");
	});

	it("leaves every other one alone", () => {
		assert.equal(command("|words|", "a"), undefined);
		assert.equal(after("|words|", "B", { isCommand: true, shift: true }), undefined);
	});
});

describe("typing a mark", () => {
	it("goes around the selected words", () => {
		assert.equal(after("a |word| b", "*"), "a |*word*| b");
		assert.equal(after("a |word| b", "`"), "a |`word`| b");
		assert.equal(after("a |word| b", "_"), "a |_word_| b");
	});

	it("is only the mark without any", () => {
		assert.equal(after("a |", "*"), undefined);
		assert.equal(after("a| |b", "*"), undefined);
	});
});

describe("pasting a web address", () => {
	it("makes a link of the selected words", () => {
		assert.equal(
			paste("see |the docs| now", " https://example.com/a \n"),
			"see [the docs](https://example.com/a)| now",
		);
		assert.equal(paste("|it|", "https://example.com/a_(b"), "[it](<https://example.com/a_(b>)|");
	});

	it("only pastes it elsewhere", () => {
		assert.equal(paste("see |", "https://example.com"), undefined);
		assert.equal(paste("|the docs|", "two words"), undefined);
		assert.equal(paste("|https://old.example.com|", "https://example.com"), undefined);
		assert.equal(paste("|a\nb|", "https://example.com"), undefined);
		assert.equal(paste("```\n|a|\n```", "https://example.com"), undefined);
	});
});

describe("pasting cells from a spreadsheet", () => {
	const CELLS = "Job\tRuns\r\nMail\t20\r\nPay\t1,5\r\n";
	const TABLE = "| Job  | Runs |\n| ---- | ---: |\n| Mail |   20 |\n| Pay  |  1,5 |";

	it("makes a table, with numbers on the right", () => {
		assert.equal(paste("|", CELLS), `${TABLE}|`);
	});

	it("puts an empty line around it", () => {
		assert.equal(paste("above|\nbelow", CELLS), `above\n\n${TABLE}|\n\nbelow`);
	});

	it("keeps a pipe inside its cell", () => {
		assert.equal(paste("|", "a|b\tc\nd\te"), "| a\\|b | c   |\n| ---- | --- |\n| d    | e   |".concat("|"));
	});

	it("only pastes the words in code, in a table, and when they are no cells", () => {
		assert.equal(paste("```\n|\n```", CELLS), undefined);
		assert.equal(pasted({ text: "| a |", start: 3, end: 3 }, CELLS), undefined);
		assert.equal(paste("|", "one\ttwo"), undefined);
		assert.equal(paste("|", "\tif x:\n\t\treturn"), undefined);
		assert.equal(paste("|", "\ta\n\tb"), undefined);
	});
});

describe("a block", () => {
	it("goes in with one empty line on each side", () => {
		const put = (shown: string) => result(selected(shown), asBlock(selected(shown), "---"));
		assert.equal(put("|"), "---|");
		assert.equal(put("a|b"), "a\n\n---|\n\nb");
		assert.equal(put("a\n|\nb"), "a\n\n---|\n\nb");
		assert.equal(put("a\n\n|\n\nb"), "a\n\n---|\n\nb");
	});
});

describe("the start of selected lines", () => {
	const lead = (shown: string, mark: string) => result(selected(shown), led(selected(shown), mark));

	it("changes on all of them, and comes off when all have it", () => {
		assert.equal(lead("|one\ntwo|", "- "), "|- one\n- two|");
		assert.equal(lead("|- one\n- two|", "- "), "|one\ntwo|");
		assert.equal(lead("|- one\ntwo|", "- "), "|- one\n- two|");
	});

	it("takes the place of another one", () => {
		assert.equal(lead("- a |word|", "## "), "|## a word|");
		assert.equal(lead("  - [ ] |a|", "- "), "|  - a|");
	});
});
