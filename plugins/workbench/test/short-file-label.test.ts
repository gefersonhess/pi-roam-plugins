import assert from "node:assert/strict";
import test from "node:test";
import { shortFileLabel } from "../src/short-file-label.ts";

test("shortFileLabel extracts filename, line suffix and folder name", () => {
	assert.equal(shortFileLabel("profiles/work/pi-roam/dotfiles-themes/workbench.css"), "workbench.css");
	assert.equal(shortFileLabel("profiles/work/pi-roam/dotfiles-themes/web.tsx:42"), "web.tsx:42");
	assert.equal(shortFileLabel("profiles/work/pi-roam/"), "pi-roam/");
	assert.equal(shortFileLabel("workbench.css"), "workbench.css");
	assert.equal(shortFileLabel("/"), "/");
});
