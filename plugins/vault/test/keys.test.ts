import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { chordStep, cycled, moved } from "../src/keys.ts";

describe("the dashboard's keys", () => {
	const board = [
		{ key: "a1", col: 0 },
		{ key: "a2", col: 0 },
		{ key: "a3", col: 0 },
		{ key: "b1", col: 1 },
		{ key: "c1", col: 3 },
		{ key: "c2", col: 3 },
	];

	it("moves down and up a column, and stops at its ends", () => {
		assert.equal(moved(board, "a1", "down"), "a2");
		assert.equal(moved(board, "a3", "down"), "a3");
		assert.equal(moved(board, "a1", "up"), "a1");
		assert.equal(moved(board, "a2", "last"), "a3");
		assert.equal(moved(board, undefined, "down"), "a1", "no cursor yet: the first item");
	});

	it("moves to the column beside that has items, to the nearest row", () => {
		assert.equal(moved(board, "a3", "right"), "b1");
		assert.equal(moved(board, "b1", "right"), "c1");
		assert.equal(moved(board, "c2", "left"), "b1");
		assert.equal(moved(board, "a2", "left"), "a2");
	});

	it("finds the Space chords, and names the next keys while more are needed", () => {
		const first = chordStep("");
		assert.equal(first.kind, "more");
		assert.ok(first.kind === "more" && first.next.some((each) => each.key === "t" && each.label === "+tabs"));
		const tabs = chordStep("t");
		assert.ok(tabs.kind === "more" && tabs.next.some((each) => each.key === "m" && each.label === "Matrix"));
		const run = chordStep("s");
		assert.equal(run.kind === "run" ? run.chord.command : undefined, "statusNext");
		assert.equal(chordStep("q").kind, "none");
	});

	it("cycles a task's values round, a value it doesn't know going to the first", () => {
		assert.equal(cycled(["open", "done"], "done", 1), "open");
		assert.equal(cycled(["open", "done"], "open", -1), "done");
		assert.equal(cycled(["open", "done"], "draft", 1), "open");
	});
});
