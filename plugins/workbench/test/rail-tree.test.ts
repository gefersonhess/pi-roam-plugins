import assert from "node:assert/strict";
import test from "node:test";
import { analyzeRailTree, type RailTreeRowInput, SESSION_WORKSPACE_KIND } from "../src/rail-tree.ts";

const ROOT = "root";
const PROFILE = "pedroklein.places.profile";
const WORKSTREAM = "pedroklein.places.workstream";

function buildSampleRows(): RailTreeRowInput[] {
	const rootPart = { workspace: ROOT, name: "Global" };
	const personal = { workspace: "personal", name: "Personal" };
	const dotfiles = { workspace: "dotfiles", name: "Dotfiles" };
	const marginalia = { workspace: "marginalia", name: "Marginalia" };
	const plugins = { workspace: "plugins", name: "pi-roam-plugins" };
	const trail = { workspace: "trail", name: "Trail" };

	const work = { workspace: "work", name: "Work" };
	const kes = { workspace: "kes", name: "KES" };
	const cmk = { workspace: "cmk", name: "CMK infra" };
	const kms = { workspace: "kms", name: "KMS" };
	const sandbox = { workspace: "sandbox", name: "Sandbox" };
	const firma = { workspace: "firma", name: "Firma" };

	return [
		{ workspace: "personal", kind: PROFILE, name: "Personal", path: [rootPart, personal] },
		{ workspace: "dotfiles", kind: WORKSTREAM, name: "Dotfiles", path: [rootPart, personal, dotfiles] },
		{ workspace: "marginalia", kind: WORKSTREAM, name: "Marginalia", path: [rootPart, personal, marginalia] },
		{ workspace: "plugins", kind: WORKSTREAM, name: "pi-roam-plugins", path: [rootPart, personal, plugins] },
		{ workspace: "trail", kind: WORKSTREAM, name: "Trail", path: [rootPart, personal, trail] },
		{ workspace: "work", kind: PROFILE, name: "Work", path: [rootPart, work] },
		{ workspace: "kes", kind: WORKSTREAM, name: "KES", path: [rootPart, work, kes] },
		{ workspace: "cmk", kind: WORKSTREAM, name: "CMK infra", path: [rootPart, work, kes, cmk] },
		{ workspace: "kms", kind: WORKSTREAM, name: "KMS", path: [rootPart, work, kes, kms] },
		{ workspace: "sandbox", kind: WORKSTREAM, name: "Sandbox", path: [rootPart, work, sandbox] },
		{ workspace: "firma", kind: WORKSTREAM, name: "Firma", path: [rootPart, work, sandbox, firma] },
		// Active sessions in Dotfiles, pi-roam-plugins, and KMS
		{
			workspace: "s-dotfiles",
			kind: SESSION_WORKSPACE_KIND,
			name: "SketchyBar status",
			path: [rootPart, personal, dotfiles, { workspace: "s-dotfiles", name: "SketchyBar status" }],
		},
		{
			workspace: "s-plugins",
			kind: SESSION_WORKSPACE_KIND,
			name: "Hide sidebar projects",
			path: [rootPart, personal, plugins, { workspace: "s-plugins", name: "Hide sidebar projects" }],
		},
		{
			workspace: "s-kms",
			kind: SESSION_WORKSPACE_KIND,
			name: "Rotate key",
			path: [rootPart, work, kes, kms, { workspace: "s-kms", name: "Rotate key" }],
		},
	];
}

test("analyzeRailTree keeps only places with open sessions and preserves normal tree hierarchy", () => {
	const analysis = analyzeRailTree(ROOT, buildSampleRows());

	// Active places: personal, dotfiles, plugins, work, kes, kms
	assert.deepEqual([...analysis.activePlaceIds].sort(), ["dotfiles", "kes", "kms", "personal", "plugins", "work"]);

	// Empty places are excluded
	assert.equal(analysis.activePlaceIds.has("marginalia"), false);
	assert.equal(analysis.activePlaceIds.has("trail"), false);
	assert.equal(analysis.activePlaceIds.has("cmk"), false);
	assert.equal(analysis.activePlaceIds.has("sandbox"), false);
	assert.equal(analysis.activePlaceIds.has("firma"), false);
});

test("analyzeRailTree keeps a selected empty place and its ancestors visible", () => {
	const analysis = analyzeRailTree(ROOT, buildSampleRows(), {
		selectedIds: new Set(["firma", "marginalia"]),
	});

	// Marginalia and Firma (plus ancestor Sandbox) are visible because they are selected
	assert.equal(analysis.activePlaceIds.has("marginalia"), true);
	assert.equal(analysis.activePlaceIds.has("sandbox"), true);
	assert.equal(analysis.activePlaceIds.has("firma"), true);
});
