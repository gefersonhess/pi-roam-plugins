import assert from "node:assert/strict";
import { test } from "node:test";
import { formulasIn, symbolsOf } from "../math-symbols.ts";

test("simple formulas read as their symbols", () => {
	assert.equal(symbolsOf("\\rightarrow"), "→");
	assert.equal(symbolsOf("a \\le b"), "a ≤ b");
	assert.equal(symbolsOf("\\alpha\\beta"), "αβ");
	assert.equal(symbolsOf("\\frac{a}{b}"), undefined);
	assert.equal(symbolsOf("x^2"), undefined);
});

test("the formulas of a line, never money or $$", () => {
	const line = "Bootstrap `x` $\\rightarrow$ Root $\\rightarrow$ KEK, costs $5 and $$x$$";
	assert.deepEqual(
		formulasIn(line).map(({ text }) => text),
		["→", "→"],
	);
	assert.deepEqual(formulasIn("from $5 to $10"), []);
});
