// Three-way merge by lines: the text both sides started from (`base`), the person's (`ours`) and the file's now
// (`theirs`). Changes to different lines both land; where both changed the same lines differently, the person's text
// stays and the merge says so (`conflicts`), so nothing they typed is lost and nothing the file holds is overwritten
// without them seeing it.
import { diffLines } from "diff";

/** A stretch of the base's lines (`start` up to `end`, line indexes) replaced by `lines`. */
type Hunk = { readonly start: number; readonly end: number; readonly lines: readonly string[] };

/** What a merge gives: the merged text and how many stretches both sides changed differently. */
export type Merged = { readonly text: string; readonly conflicts: number };

/** `text`'s lines, each with its line ending. */
export function linesOf(text: string): string[] {
	return text === "" ? [] : text.split(/(?<=\n)/);
}

/** The stretches of `base` that `other` changed. */
function hunksOf(base: string, other: string): Hunk[] {
	const hunks: Hunk[] = [];
	let at = 0;
	let open: { start: number; end: number; lines: string[] } | undefined;
	for (const part of diffLines(base, other)) {
		const lines = linesOf(part.value);
		if (!part.added && !part.removed) {
			if (open !== undefined) hunks.push(open);
			open = undefined;
			at += lines.length;
			continue;
		}
		open ??= { start: at, end: at, lines: [] };
		if (part.removed) {
			at += lines.length;
			open.end = at;
		} else open.lines.push(...lines);
	}
	if (open !== undefined) hunks.push(open);
	return hunks;
}

/** Whether hunks `a` and `b` touch the same lines (or insert at the same place). */
function overlaps(a: Hunk, b: Hunk): boolean {
	if (a.start === a.end && b.start === b.end) return a.start === b.start;
	return a.start < b.end && b.start < a.end ? true : a.start === b.start && (a.start === a.end || b.start === b.end);
}

/** The same replacement. */
function same(a: Hunk, b: Hunk): boolean {
	return a.start === b.start && a.end === b.end && a.lines.join("") === b.lines.join("");
}

/** `base`, `ours` and `theirs` merged (see the file's head). */
export function merge3(base: string, ours: string, theirs: string): Merged {
	if (ours === theirs) return { text: ours, conflicts: 0 };
	if (ours === base) return { text: theirs, conflicts: 0 };
	if (theirs === base) return { text: ours, conflicts: 0 };
	const baseLines = linesOf(base);
	const mine = hunksOf(base, ours);
	const yours = hunksOf(base, theirs);
	const out: string[] = [];
	let at = 0;
	let conflicts = 0;
	let i = 0;
	let j = 0;
	while (i < mine.length || j < yours.length) {
		const a = mine[i];
		const b = yours[j];
		let take: Hunk;
		if (a !== undefined && b !== undefined && overlaps(a, b)) {
			// Both changed these lines: the person's text, over the union of the two stretches.
			if (!same(a, b)) conflicts++;
			const start = Math.min(a.start, b.start);
			const end = Math.max(a.end, b.end);
			const lead = baseLines.slice(start, a.start);
			const tail = baseLines.slice(a.end, end);
			take = { start, end, lines: [...lead, ...a.lines, ...tail] };
			i++;
			j++;
		} else if (b === undefined || (a !== undefined && a.start <= b.start)) {
			take = a as Hunk;
			i++;
		} else {
			take = b;
			j++;
		}
		if (take.start < at) continue;
		out.push(...baseLines.slice(at, take.start), ...take.lines);
		at = take.end;
	}
	out.push(...baseLines.slice(at));
	return { text: out.join(""), conflicts };
}
