import { nextItem, shifted } from "./lists.ts";
import { fromCells } from "./tables.ts";

/** What a field holds, and the part of it that is selected. */
export type Selected = { readonly text: string; readonly start: number; readonly end: number };

/** Puts `text` in place of `start` to `end`, then selects `select`. */
export type Edit = Selected & { readonly select: readonly [number, number] };

type Star = "**" | "*";
type Press = { readonly key: string; readonly isCommand: boolean; readonly shift: boolean };

const WEB = /^https?:\/\/\S+$/i;
const FENCES = /^[ \t]*(```|~~~)/gm;
/** Words that already have the mark, inside a longer selection. */
const HELD: Readonly<Record<Star, RegExp>> = {
	"**": /\*\*(?=[^\s*])(.+?)(?<=[^\s*])\*\*/g,
	"*": /(?<!\*)\*(?=[^\s*])([^*]+)(?<=\S)\*(?!\*)/g,
};
const STRAY: Readonly<Record<Star, RegExp>> = { "**": /\*\*/, "*": /(?<!\*)\*(?!\*)/ };
const LED = /^([ \t]*)(#{1,6} |> |[-*+] \[[ xX]\] |[-*+] |\d{1,9}[.)] )?/;
const LEAD = /^\s*(?:(?:[-*+]|\d{1,9}[.)])\s+(?:\[[ xX]\]\s+)?|#{1,6}\s+|>\s?)?/;

/** What a key does to the Markdown in a field, or undefined when it only does what it always does. */
export function pressed(selected: Selected, { key, isCommand, shift }: Press): Edit | undefined {
	if (isCommand) {
		if (shift) return undefined;
		const name = key.toLowerCase();
		if (name === "b") return toggled(selected, "**");
		if (name === "i") return toggled(selected, "*");
		return name === "k" ? linked(selected) : undefined;
	}
	if (key === "*" || key === "_" || key === "`") {
		return trimmed(selected).start < selected.end ? rewritten(selected, (words) => key + words + key) : undefined;
	}
	if (isInCode(selected)) return undefined;
	if (key === "Enter" && !shift) return nextItem(selected);
	return key === "Tab" ? shifted(selected, shift) : undefined;
}

/** A web address pasted over words becomes a link on them, and spreadsheet cells become a table. */
export function pasted(selected: Selected, clipboard: string): Edit | undefined {
	if (isInCode(selected)) return undefined;
	const cells = isInRow(selected) ? undefined : fromCells(clipboard);
	if (cells !== undefined) return asBlock(selected, cells);
	const address = clipboard.trim();
	const { text, start, end } = trimmed(selected);
	const words = text.slice(start, end);
	if (!WEB.test(address) || words === "" || words.includes("\n") || WEB.test(words)) return undefined;
	const link = `[${words}](${/[()]/.test(address) ? `<${address}>` : address})`;
	return { start, end, text: link, select: [start + link.length, start + link.length] };
}

/** Puts `block` in with an empty line on both sides, so that it doesn't run into what is there. */
export function asBlock(
	{ text, start, end }: Selected,
	block: string,
	select: Edit["select"] = [block.length, block.length],
): Edit {
	const [before, after] = [text.slice(0, start), text.slice(end)];
	const above = before === "" || before.endsWith("\n\n") ? "" : before.endsWith("\n") ? "\n" : "\n\n";
	const below = after === "" || after.startsWith("\n\n") ? "" : after.startsWith("\n") ? "\n" : "\n\n";
	const from = start + above.length;
	return { start, end, text: above + block + below, select: [from + select[0], from + select[1]] };
}

const isInRow = ({ text, start }: Selected) => /^[ \t]*\|/.test(text.slice(text.lastIndexOf("\n", start - 1) + 1));

/** Puts `lead` before each selected line in place of its own, or takes it off when all have it. */
export function led({ text, start, end }: Selected, lead: string): Edit {
	const from = text.lastIndexOf("\n", start - 1) + 1;
	const next = text.indexOf("\n", end);
	const to = next === -1 ? text.length : next;
	const parts = text
		.slice(from, to)
		.split("\n")
		.map((line) => {
			const [, space = "", old = ""] = line.match(LED)!;
			return { space, old, words: line.slice(space.length + old.length) };
		});
	const isOn = parts.every(({ old }) => old === lead);
	const written = parts.map(({ space, words }) => space + (isOn ? "" : lead) + words).join("\n");
	return { start: from, end: to, text: written, select: [from, from + written.length] };
}

export const isInCode = ({ text, start }: Selected) => (text.slice(0, start).match(FENCES)?.length ?? 0) % 2 === 1;

function trimmed({ text, start, end }: Selected): Selected {
	const words = text.slice(start, end);
	if (words.trim() === "") return { text, start: end, end };
	return {
		text,
		start: start + words.length - words.trimStart().length,
		end: end - words.length + words.trimEnd().length,
	};
}

function linked(selected: Selected): Edit {
	const { text, start, end } = trimmed(selected);
	const words = text.slice(start, end);
	const isAddress = WEB.test(words);
	const caret = isAddress || words === "" ? start + 1 : end + 3;
	return { start, end, text: isAddress ? `[](${words})` : `[${words}]()`, select: [caret, caret] };
}

/** Words can be bold and italic at once, so `***` holds both marks. */
function hasMark(before: string, after: string, mark: Star): boolean {
	const stars = Math.min(before.match(/\**$/)![0].length, after.match(/^\**/)![0].length);
	return mark === "**" ? stars >= 2 : stars % 2 === 1;
}

function toggled(selected: Selected, mark: Star): Edit | undefined {
	const { text, start, end } = trimmed(selected);
	if (start === end) return { start, end, text: mark + mark, select: [start + mark.length, start + mark.length] };
	const words = text.slice(start, end);
	if (hasMark(text.slice(0, start), text.slice(end), mark)) {
		const from = start - mark.length;
		return { start: from, end: end + mark.length, text: words, select: [from, from + words.length] };
	}
	if (partsOf(words).every(({ words }) => words === "" || isWhole(words, mark)))
		return rewritten(selected, (words) => words.slice(mark.length, -mark.length));
	return rewritten(selected, (words) => mark + words.replace(HELD[mark], "$1") + mark);
}

function isWhole(words: string, mark: Star): boolean {
	const inside = words.slice(mark.length, -mark.length);
	return inside !== "" && hasMark(words.match(/^\**/)![0], words.match(/\**$/)![0], mark) && !STRAY[mark].test(inside);
}

/** The lines of a selection. A mark can't hold two paragraphs or items, so each line gets its own, after its bullet. */
const partsOf = (words: string) =>
	words.split("\n").map((line) => {
		const lead = line.match(LEAD)![0];
		const kept = line.slice(lead.length).trimEnd();
		return { lead, words: kept, tail: line.slice(lead.length + kept.length) };
	});

function rewritten(selected: Selected, change: (words: string) => string): Edit {
	const { text, start, end } = trimmed(selected);
	const changed = partsOf(text.slice(start, end))
		.map(({ lead, words, tail }) => lead + (words && change(words)) + tail)
		.join("\n");
	return { start, end, text: changed, select: [start, start + changed.length] };
}
