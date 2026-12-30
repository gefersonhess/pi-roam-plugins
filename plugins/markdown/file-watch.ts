// A file's stamp, followed while a page holds the file: its machine watches it and says when it may have changed; the
// file is then read again (once a burst of changes settles) and a new stamp told. Spurious changes tell nothing: the
// stamp is told only when it differs, so our own save (whose stamp the page already has) changes nothing there.
import {
	BACKGROUND_CONTEXT,
	type Context,
	type FollowAttachment,
	type FollowObserver,
} from "@earendil-works/pi-roam/v1";
import type { ExecutionEnv } from "@earendil-works/pi-roam/v1/worker";

/** How long a burst of changes settles before the file is read again, in milliseconds. */
export const SETTLE_MS = 150;

/** What a machine's watch reports (`FileChange`). */
export type FileChange = Parameters<Parameters<ExecutionEnv["watch"]>[1]>[0];

/** The stamp told while the file can't be read (gone, out of reach): no text has it. */
export const UNREAD = "";

/** The file reached: where it is watched from (its machine's file system) and its real path (links followed). */
export type Reached = { readonly env: Pick<ExecutionEnv, "watch">; readonly real: string };

/** What following a file takes: how to reach it (checked anew each time) and how to read its stamp. */
export type Follow<R extends Reached> = {
	readonly reach: (context: Context) => Promise<R>;
	readonly stampOf: (reached: R, context: Context) => Promise<string>;
};

/** Whether a change of `paths` may have changed the file at `real`: it, or a folder above it (a move of it). */
export function touches(paths: readonly string[], real: string): boolean {
	return paths.some((path) => path === real || real.startsWith(path.endsWith("/") ? path : `${path}/`));
}

/**
 * Follows the file's stamp for `observer`: watched first, then read, so a change made while it reads is not missed.
 * Never rejects: a file out of reach is `UNREAD`, a machine that can't watch is read only as the page asks.
 */
export async function followStamp<R extends Reached>(
	follow: Follow<R>,
	observer: FollowObserver<unknown>,
	context: Context,
): Promise<FollowAttachment<string>> {
	let stopped = false;
	let timer: ReturnType<typeof setTimeout> | undefined;
	let reading: Promise<void> | undefined;
	let again = false;
	let last = UNREAD;
	const stampNow = async (reached: R | undefined) => {
		try {
			return await follow.stampOf(reached ?? (await follow.reach(context)), context);
		} catch {
			return UNREAD;
		}
	};
	// Read again, one read at a time: a change during one reads once more after it.
	const read = () => {
		if (reading !== undefined) {
			again = true;
			return;
		}
		reading = (async () => {
			do {
				again = false;
				const stamp = await stampNow(undefined);
				if (stopped) return;
				if (stamp === last) continue;
				last = stamp;
				observer.advance({ kind: "value", value: stamp, ops: [["r", stamp]], retired: false }, context);
			} while (again && !stopped);
		})().finally(() => {
			reading = undefined;
		});
	};
	const settle = () => {
		if (stopped) return;
		clearTimeout(timer);
		timer = setTimeout(read, SETTLE_MS);
	};
	let reached: R | undefined;
	try {
		reached = await follow.reach(context);
	} catch {
		reached = undefined;
	}
	let watcher: { stop(context: Context): Promise<void> } | undefined;
	if (reached !== undefined) {
		const real = reached.real;
		const onChange = (change: FileChange) => {
			// Paths that may hold the file; a lost stretch or a failed watch reads it once (the page polls slowly after).
			if (change.kind !== "paths" || touches(change.paths, real)) settle();
		};
		try {
			// The file itself: its folders above are watched too, and a file renamed onto it (an atomic save) counts.
			const watched = await reached.env.watch([{ path: real }], onChange, context);
			if (watched.ok) watcher = watched.value;
		} catch {
			watcher = undefined;
		}
	}
	last = await stampNow(reached);
	return {
		value: last,
		detach: () => {
			stopped = true;
			clearTimeout(timer);
			void watcher?.stop(BACKGROUND_CONTEXT);
		},
	};
}
