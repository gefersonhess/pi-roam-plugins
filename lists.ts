import type { Edit, Selected } from "./typing.ts";

/** `indent` and `content` are the columns where the marker and the words begin. `number` is null for a bullet. */
type Item = {
	readonly indent: number;
	readonly content: number;
	readonly marker: string;
	readonly number: number | null;
	readonly head: string;
	readonly box: boolean;
	readonly words: string;
};

const ITEM = /^([ \t]*)([-*+]|(\d{1,9})[.)])([ \t]{1,4}|$)(\[[ xX]\][ \t]+)?(.*)$/;
const RULE = /^[ \t]*([-*])([ \t]*\1){2,}[ \t]*$/;
const TAB = 4;

const isBlank = (line: string) => line.trim() === "";
const indentOf = (line: string) => {
	let column = 0;
	for (const each of line.match(/^[ \t]*/)![0]) column += each === "\t" ? TAB - (column % TAB) : 1;
	return column;
};

function itemOf(line: string): Item | undefined {
	const found = RULE.test(line) ? null : ITEM.exec(line);
	if (found === null) return undefined;
	const [, space = "", marker = "", digits, gap = "", box = "", words = ""] = found;
	const indent = indentOf(line);
	return {
		indent,
		content: indent + marker.length + (gap.length || 1),
		marker,
		number: digits === undefined ? null : Number(digits),
		head: space + marker + gap + box,
		box: box !== "",
		words,
	};
}

/** Whether `line` is part of `item`, or of one that follows it in the same list. */
const isFrom = (line: string, item: Item) =>
	isBlank(line) || indentOf(line) >= item.content || (itemOf(line)?.indent ?? -1) >= item.indent;

function endOf(lines: readonly string[], from: number, isIn: (line: string) => boolean): number {
	let end = from;
	for (let i = from; i < lines.length && (isBlank(lines[i]!) || isIn(lines[i]!)); i++)
		if (!isBlank(lines[i]!)) end = i + 1;
	return end;
}

type Placed = { readonly lines: readonly string[]; readonly content: number; readonly next: number };

/** Items of one level, with what they hold, put at `indent` and numbered from `number`. */
function placed(lines: readonly string[], indent: number, number: number): Placed {
	let next = number;
	let last: Item | undefined;
	let content = indent;
	const written = lines.map((line) => {
		const item = itemOf(line);
		if (item !== undefined && (last === undefined || item.indent < last.content)) {
			const marker = item.number === null ? item.marker : `${next++}${item.marker.at(-1)}`;
			last = item;
			content = indent + marker.length + item.content - item.indent - item.marker.length;
			return " ".repeat(indent) + marker + line.trimStart().slice(item.marker.length);
		}
		if (isBlank(line) || last === undefined) return line;
		return " ".repeat(Math.max(0, indentOf(line) + content - last.content)) + line.trimStart();
	});
	return { lines: written, content, next };
}

/** The items from `from` on, in the level of `item`, numbered from `next` if they counted on from `expected`. */
function countedOn(lines: readonly string[], from: number, item: Item, expected: number, next: number) {
	const rest = lines.slice(
		from,
		endOf(lines, from, (line) => isFrom(line, item)),
	);
	const first = rest.map(itemOf).find((each) => each !== undefined);
	return first?.number === expected && expected !== next ? placed(rest, first.indent, next).lines : [];
}

/** The items above line `at` that its own item is beside and inside of. */
function around(lines: readonly string[], at: number, { indent }: Item) {
	let beside: { readonly item: Item; readonly at: number } | undefined;
	for (let i = at - 1; i >= 0; i--) {
		const line = lines[i]!;
		const item = itemOf(line);
		if (item === undefined && !isBlank(line) && indentOf(line) === 0) break;
		if (item === undefined || item.indent > indent) continue;
		if (indent >= item.content) return { beside, inside: item };
		beside ??= { item, at: i };
	}
	return { beside, inside: undefined };
}

function lineAt(lines: readonly string[], offset: number) {
	let from = 0;
	let at = 0;
	while (from + lines[at]!.length < offset) from += lines[at++]!.length + 1;
	return { at, column: offset - from, from };
}

/** Enter in a list begins its next item. In an empty item it leaves the list, one level at a time. */
export function nextItem({ text, start, end }: Selected): Edit | undefined {
	if (start !== end) return undefined;
	const lines = text.split("\n");
	const { at, column, from } = lineAt(lines, start);
	const line = lines[at]!;
	const item = itemOf(line);
	if (item === undefined || column < item.head.length) return undefined;
	if (isBlank(item.words)) {
		if (around(lines, at, item).inside !== undefined) return shifted({ text, start, end }, true);
		// Without a blank line between them, the next words would still belong to the item above.
		const gap = at > 0 && !isBlank(lines[at - 1]!) ? "\n" : "";
		return { start: from, end: from + line.length, text: gap, select: [from + gap.length, from + gap.length] };
	}
	const head = item.head.replace(/\[[xX]\]/, "[ ]");
	const until = endOf(lines, at + 1, (each) => indentOf(each) >= item.content);
	const number = (item.number ?? 0) + 1;
	const own = placed([head + line.slice(column), ...lines.slice(at + 1, until)], item.indent, number);
	const after = countedOn(lines, until, item, number, number + 1);
	const changed = until - at - 1 + after.length;
	const caret = start + 1 + own.lines[0]!.length - (line.length - column);
	return {
		start,
		end: start + [line.slice(column), ...lines.slice(at + 1, at + 1 + changed)].join("\n").length,
		text: `\n${[...own.lines, ...after].join("\n")}`,
		select: [caret, caret],
	};
}

/** Tab puts the selected items inside the one above them. Shift+Tab, `isOut`, takes them out of the one they are in. */
export function shifted({ text, start, end }: Selected, isOut: boolean): Edit | undefined {
	const lines = text.split("\n");
	const first = lineAt(lines, start);
	const last = lineAt(lines, end > start && text[end - 1] === "\n" ? end - 1 : end);
	const item = itemOf(lines[first.at]!);
	if (item === undefined || !lines.slice(first.at, last.at + 1).every((line) => isFrom(line, item))) return undefined;
	const until = endOf(lines, last.at + 1, (line) => indentOf(line) >= item.content);
	const own = lines.slice(first.at, Math.max(until, last.at + 1));
	const stop = first.at + own.length;
	const { beside, inside } = around(lines, first.at, item);

	let written: readonly string[];
	if (isOut) {
		if (item.indent === 0) return undefined;
		const number = inside === undefined ? (item.number ?? 1) : (inside.number ?? 0) + 1;
		const out = placed(own, inside?.indent ?? 0, number);
		const left = lines.slice(
			stop,
			endOf(lines, stop, (line) => isFrom(line, item)),
		);
		const kept = inside === undefined ? left : placed(left, out.content, 1).lines;
		const after = inside === undefined ? [] : countedOn(lines, stop + left.length, inside, number, out.next);
		written = [...out.lines, ...kept, ...after];
	} else {
		if (beside === undefined) return undefined;
		const held = lines
			.slice(beside.at + 1, first.at)
			.map(itemOf)
			.filter((each) => each !== undefined);
		const above = held.filter((each) => each.indent < held[0]!.content).at(-1);
		const into = placed(own, above?.indent ?? beside.item.content, (above?.number ?? 0) + 1);
		const expected = (item.number ?? 0) + own.map(itemOf).filter((each) => each && each.indent < item.content).length;
		written = [...into.lines, ...countedOn(lines, stop, item, expected, item.number ?? 1)];
	}

	const old = lines.slice(first.at, first.at + written.length);
	const place = (offset: number) => {
		const { at, column, from } = lineAt(lines, offset);
		const index = at - first.at;
		if (index >= written.length) return offset + written.join("\n").length - old.join("\n").length;
		const before = written.slice(0, index).join("\n").length - old.slice(0, index).join("\n").length;
		return from + before + Math.max(0, column + written[index]!.length - old[index]!.length);
	};
	return {
		start: first.from,
		end: first.from + old.join("\n").length,
		text: written.join("\n"),
		select: [place(start), place(end)],
	};
}
