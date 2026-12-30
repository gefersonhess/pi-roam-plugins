// Small edits and readings of a note's lines that the Vim actions run: the link at the caret, a checklist item's box,
// and the time as Templater wrote it.

/** The link around column `at` of `line`: a `[[wiki link]]`'s note, a `[text](target)`'s target, or a bare web address. */
export function linkAt(line: string, at: number): string | undefined {
	const kinds: readonly [RegExp, (found: RegExpExecArray) => string | undefined][] = [
		[/\[\[([^\]|#]*)(?:#[^\]|]*)?(?:\|[^\]]*)?\]\]/g, (found) => found[1]],
		[/\[[^\]]*\]\(\s*<?([^)\s>]+)>?(?:\s+"[^"]*")?\s*\)/g, (found) => found[1]],
		[/\bhttps?:\/\/[^\s)>\]]+/g, (found) => found[0]],
	];
	for (const [pattern, target] of kinds)
		for (const found of line.matchAll(pattern)) {
			const start = found.index ?? 0;
			if (at < start || at > start + found[0].length) continue;
			const link = target(found as RegExpExecArray)?.trim();
			if (link === undefined || link === "") continue;
			const bare = link.split("#")[0] ?? "";
			try {
				return /^[a-z][a-z0-9+.-]*:/i.test(link) ? link : decodeURIComponent(bare);
			} catch {
				return bare;
			}
		}
	return undefined;
}

/** `line` with its checklist box ticked or cleared, made a checklist item where it isn't one. */
export function checkboxToggled(line: string): string {
	const item = /^(\s*(?:[-*+]|\d+[.)])\s+)\[( |x|X)\]/.exec(line);
	if (item !== null) {
		const mark = item[2] === " " ? "x" : " ";
		return `${item[1]}[${mark}]${line.slice(item[0].length)}`;
	}
	const listed = /^(\s*(?:[-*+]|\d+[.)])\s+)/.exec(line);
	if (listed !== null) return `${listed[1]}[ ] ${line.slice(listed[0].length)}`;
	const indent = /^\s*/.exec(line)?.[0] ?? "";
	return `${indent}- [ ] ${line.slice(indent.length)}`;
}

/** `date` as Templater's `YYYY-MM-DD`, with ` HH:mm` when `time`. */
export function stampAt(date: Date, time: boolean): string {
	const two = (n: number) => String(n).padStart(2, "0");
	const day = `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
	return time ? `${day} ${two(date.getHours())}:${two(date.getMinutes())}` : day;
}
