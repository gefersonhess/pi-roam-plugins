// A note's headings, read from its Markdown lines (`#` headings outside the frontmatter and code blocks), and the move
// of a heading's section past its neighbour (Marginalia's outline, over the file's text instead of a document's).
import type { Edit } from "./typing.ts";

/** A heading: its level, its words, which heading it is in order (`start`), and where its line begins (`at`). */
export type Heading = {
	readonly level: number;
	readonly words: string;
	readonly start: number;
	readonly at: number;
};

const ATX = /^ {0,3}(#{1,6})(?:[ \t]+(.*?))?(?:[ \t]+#+)?[ \t]*$/;
const FENCE = /^ {0,3}(`{3,}|~{3,})/;

/** The headings of `markdown`, in order. */
export function headingsOf(markdown: string): readonly Heading[] {
	const headings: Heading[] = [];
	let at = 0;
	let fence: string | undefined;
	const lines = markdown.split("\n");
	let first = 0;
	// Frontmatter: a `---` first line, up to the next `---` or `...` line.
	if (lines[0]?.trimEnd() === "---") {
		const end = lines.findIndex((line, i) => i > 0 && /^(---|\.\.\.)\s*$/.test(line));
		if (end !== -1) {
			for (let i = 0; i <= end; i++) at += (lines[i]?.length ?? 0) + 1;
			first = end + 1;
		}
	}
	for (let i = first; i < lines.length; i++) {
		const line = lines[i] ?? "";
		const fenced = FENCE.exec(line);
		if (fenced !== null) {
			const mark = fenced[1] ?? "";
			if (fence === undefined) fence = mark;
			else if (mark[0] === fence[0] && mark.length >= fence.length) fence = undefined;
		} else if (fence === undefined) {
			const heading = ATX.exec(line);
			if (heading !== null)
				headings.push({
					level: heading[1]?.length ?? 1,
					words: (heading[2] ?? "").trim(),
					start: headings.length,
					at,
				});
		}
		at += line.length + 1;
	}
	return headings;
}

/** The heading of the section that `headings[index]`'s section can change places with, `by` one up or down. */
export function neighbour(headings: readonly Heading[], index: number, by: -1 | 1): number | undefined {
	const level = headings[index]?.level;
	if (level === undefined) return undefined;
	for (let i = index + by; headings[i] !== undefined && (headings[i]?.level ?? 0) >= level; i += by)
		if (headings[i]?.level === level) return i;
	return undefined;
}

/** Moves a heading, with all that is under it, past the section before or after it. */
export function sectionMoved(markdown: string, index: number, by: -1 | 1): Edit | undefined {
	const headings = headingsOf(markdown);
	const here = headings[index];
	const other = here === undefined ? undefined : neighbour(headings, index, by);
	if (here === undefined || other === undefined) return undefined;
	const [first, second] = [Math.min(index, other), Math.max(index, other)];
	const start = headings[first]?.at ?? 0;
	const middle = headings[second]?.at ?? 0;
	const next = headings.find((heading, i) => i > second && heading.level <= here.level);
	const end = next === undefined ? markdown.length : next.at;
	const [above, gap] = split(markdown.slice(start, middle));
	const [below, rest] = split(markdown.slice(middle, end));
	const text = below + parted(gap) + above + (next === undefined ? rest : parted(rest));
	const at = start + (by === 1 ? below.length + parted(gap).length : 0);
	return { start, end, text, select: [at, at] };
}

function split(section: string): readonly [string, string] {
	const words = section.trimEnd();
	return [words, section.slice(words.length)];
}

/** With an empty line, so that what now comes before a heading doesn't become part of it. */
const parted = (gap: string) => (/\n[ \t]*\n/.test(gap) ? gap : "\n\n");

/** `markdown` without its frontmatter, for the preview: the properties aren't part of what is read. */
export function withoutFrontmatter(markdown: string): string {
	const matched = /^---[ \t]*\n[\s\S]*?\n(?:---|\.\.\.)[ \t]*(?:\n|$)/.exec(markdown);
	return matched === null ? markdown : markdown.slice(matched[0].length);
}
