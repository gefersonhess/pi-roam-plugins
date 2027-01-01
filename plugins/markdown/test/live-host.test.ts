import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { WorkspaceId } from "@earendil-works/pi-roam/v1";
import type { MachineId } from "@earendil-works/pi-roam/v1/environments";
import { pictureUrlFor } from "../live-host.ts";

const where = { workspace: "w1" as WorkspaceId, machine: "m1" as MachineId };
const note = "/home/me/notes/day/today.md";

describe("Live's pictures", () => {
	it("reads a relative path from the note's folder, through the download route", () => {
		assert.equal(
			pictureUrlFor(where, note, "images/a.png"),
			"/x/pi.files/download/w1/m1/home/me/notes/day/images/a.png",
		);
		assert.equal(pictureUrlFor(where, note, "./a.png"), "/x/pi.files/download/w1/m1/home/me/notes/day/a.png");
		assert.equal(pictureUrlFor(where, note, "../b.png"), "/x/pi.files/download/w1/m1/home/me/notes/b.png");
	});

	it("takes an absolute path as it is, and encodes each name", () => {
		assert.equal(pictureUrlFor(where, note, "/tmp/a b.png"), "/x/pi.files/download/w1/m1/tmp/a%20b.png");
		assert.equal(
			pictureUrlFor(where, note, "my%20pic.png"),
			"/x/pi.files/download/w1/m1/home/me/notes/day/my%20pic.png",
		);
	});

	it("shows a web address as it is, and nothing for other schemes or nothing named", () => {
		assert.equal(pictureUrlFor(where, note, "https://example.com/a.png"), "https://example.com/a.png");
		assert.equal(pictureUrlFor(where, note, "file:///a.png"), undefined);
		assert.equal(pictureUrlFor(where, note, "  "), undefined);
	});
});
