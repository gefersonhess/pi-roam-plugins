import assert from "node:assert/strict";
import test from "node:test";
import { formatLspDiagnostics, globToRegExp, isPathIncluded } from "../src/lsp-client.ts";

test("glob matching and diagnostic formatting", () => {
	assert.equal(globToRegExp("**/*.ts").test("src/lsp-client.ts"), true);
	assert.equal(isPathIncluded("src/lsp-client.ts", ["**/*.ts"], ["**/node_modules/**"]), true);
	assert.equal(isPathIncluded("node_modules/x.ts", ["**/*.ts"], ["**/node_modules/**"]), false);
	assert.equal(formatLspDiagnostics("vtsls", "/repo/src/a.ts", [], "/repo"), "✅ vtsls: no diagnostics");
});
