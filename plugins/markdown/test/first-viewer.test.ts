import assert from "node:assert/strict";
import test from "node:test";
import { chooserOf, EDITOR_VIEWER, RENDERED_VIEWER } from "../first-viewer.ts";

/** A button as React DOM leaves it: its fiber under a key of its own, the viewers menu a few steps up. */
function buttonUnder(showing: unknown, steps = 3) {
	let fiber: { memoizedProps: unknown; return: unknown } = { memoizedProps: { showing }, return: null };
	for (let step = 0; step < steps; step++) fiber = { memoizedProps: { children: "Rendered" }, return: fiber };
	return { __reactFiber$abc123: fiber };
}

test("the pane's choose is found up from the viewers menu's button", () => {
	const chosen: string[] = [];
	const showing = {
		viewers: [{ viewer: RENDERED_VIEWER }, { viewer: EDITOR_VIEWER }, { viewer: "pi.files.text" }],
		choose: (viewer: string) => chosen.push(viewer),
	};
	chooserOf(buttonUnder(showing))?.(EDITOR_VIEWER);
	assert.deepEqual(chosen, [EDITOR_VIEWER]);
});

test("nothing is chosen where the editor isn't among the file's viewers", () => {
	const showing = { viewers: [{ viewer: RENDERED_VIEWER }], choose: () => assert.fail("chosen") };
	assert.equal(chooserOf(buttonUnder(showing)), undefined);
});

test("a button without a fiber, or with the menu too far up, gives nothing", () => {
	const showing = { viewers: [{ viewer: EDITOR_VIEWER }], choose: () => undefined };
	assert.equal(chooserOf({}), undefined);
	assert.equal(chooserOf(buttonUnder(showing, 80)), undefined);
});
