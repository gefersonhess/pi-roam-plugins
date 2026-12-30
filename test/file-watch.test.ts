import assert from "node:assert/strict";
import { test } from "node:test";
import { BACKGROUND_CONTEXT, type FollowObserver } from "@earendil-works/pi-roam/v1";
import { type FileChange, followStamp, type Reached, SETTLE_MS, touches, UNREAD } from "../file-watch.ts";

test("a change of the file, or of a folder above it, touches it; a sibling's doesn't", () => {
	const real = "/notes/daily/today.md";
	assert.equal(touches([real], real), true);
	assert.equal(touches(["/notes/daily"], real), true);
	assert.equal(touches(["/notes/"], real), true);
	assert.equal(touches(["/notes/daily/other.md", "/notes/daily/today.md.bak"], real), false);
	assert.equal(touches(["/notes/dai"], real), false);
	assert.equal(touches([], real), false);
});

/** A machine with one watched file: its text set by the test, its watch's changes told by `change`. */
function machine(text: string | undefined) {
	const state = { text, reads: 0, stopped: false, watchFails: false };
	let onChange: ((change: FileChange) => void) | undefined;
	const env: Reached["env"] = {
		watch: async (_targets, listener) => {
			if (state.watchFails) return { ok: false, error: new Error("no watch") } as never;
			onChange = listener;
			return {
				ok: true,
				value: {
					mode: "native",
					stop: async () => {
						state.stopped = true;
					},
				},
			} as never;
		},
	};
	const follow = {
		reach: async () => ({ env, real: "/notes/today.md" }),
		stampOf: async () => {
			state.reads++;
			if (state.text === undefined) throw new Error("gone");
			return `stamp:${state.text}`;
		},
	};
	return { state, follow, change: (change: FileChange) => onChange?.(change) };
}

/** An observer that keeps the values told. */
function observer() {
	const told: unknown[] = [];
	const it: FollowObserver<unknown> = {
		advance: (call) => {
			if (call.kind === "value") told.push(call.value);
		},
		end: () => {},
	};
	return { told, it };
}

const settled = () => new Promise((done) => setTimeout(done, SETTLE_MS + 50));

test("the first stamp is the file's; a change tells a new one once the burst settles", async () => {
	const { state, follow, change } = machine("one");
	const { told, it } = observer();
	const attached = await followStamp(follow, it, BACKGROUND_CONTEXT);
	assert.equal(attached.value, "stamp:one");
	state.text = "two";
	change({ kind: "paths", paths: ["/notes/today.md"] });
	change({ kind: "paths", paths: ["/notes/today.md"] });
	change({ kind: "paths", paths: ["/notes"] });
	await settled();
	assert.deepEqual(told, ["stamp:two"]);
	assert.equal(state.reads, 2);
	attached.detach();
	assert.equal(state.stopped, true);
});

test("a change elsewhere reads nothing; one that leaves the text as it was tells nothing", async () => {
	const { state, follow, change } = machine("one");
	const { told, it } = observer();
	const attached = await followStamp(follow, it, BACKGROUND_CONTEXT);
	change({ kind: "paths", paths: ["/notes/other.md"] });
	await settled();
	assert.equal(state.reads, 1);
	// Our own save: the file changed, its stamp is the one the page has.
	change({ kind: "paths", paths: ["/notes/today.md"] });
	await settled();
	assert.equal(state.reads, 2);
	assert.deepEqual(told, []);
	attached.detach();
});

test("an overflow or a failed watch reads the file again; a file gone is unread", async () => {
	const { state, follow, change } = machine("one");
	const { told, it } = observer();
	const attached = await followStamp(follow, it, BACKGROUND_CONTEXT);
	state.text = "two";
	change({ kind: "overflow" });
	await settled();
	state.text = undefined;
	change({ kind: "failed", error: new Error("too many") as never });
	await settled();
	assert.deepEqual(told, ["stamp:two", UNREAD]);
	attached.detach();
});

test("a machine that can't watch still gives the first stamp; nothing is told after a detach", async () => {
	const failing = machine("one");
	failing.state.watchFails = true;
	const attached = await followStamp(failing.follow, observer().it, BACKGROUND_CONTEXT);
	assert.equal(attached.value, "stamp:one");
	attached.detach();
	const { state, follow, change } = machine("one");
	const { told, it } = observer();
	const other = await followStamp(follow, it, BACKGROUND_CONTEXT);
	state.text = "two";
	change({ kind: "paths", paths: ["/notes/today.md"] });
	other.detach();
	await settled();
	assert.deepEqual(told, []);
	assert.equal(state.reads, 1);
});
