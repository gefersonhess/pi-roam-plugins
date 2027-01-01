import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { pictureAt } from "../live-host.ts";

const note = "/home/me/notes/day/today.md";

describe("Live's pictures", () => {
	it("reads a relative path from the note's folder", () => {
		assert.deepEqual(pictureAt(note, "images/a.png"), { kind: "file", path: "/home/me/notes/day/images/a.png" });
		assert.deepEqual(pictureAt(note, "./a.png"), { kind: "file", path: "/home/me/notes/day/a.png" });
		assert.deepEqual(pictureAt(note, "../b.png"), { kind: "file", path: "/home/me/notes/b.png" });
	});

	it("takes an absolute path as it is, its escapes read", () => {
		assert.deepEqual(pictureAt(note, "/tmp/a b.png"), { kind: "file", path: "/tmp/a b.png" });
		assert.deepEqual(pictureAt(note, "my%20pic.png"), { kind: "file", path: "/home/me/notes/day/my pic.png" });
	});

	it("shows a web address as it is, and nothing for other schemes or nothing named", () => {
		assert.deepEqual(pictureAt(note, "https://example.com/a.png"), { kind: "web", url: "https://example.com/a.png" });
		assert.equal(pictureAt(note, "file:///a.png"), undefined);
		assert.equal(pictureAt(note, "  "), undefined);
	});
});
