// What Live shares between its parts (`live-inline.ts`, `live-blocks.ts`, wired in `editor.tsx`): Live is the Write
// view's text drawn as it reads, the Markdown's marks hidden, and each block (a table, a diagram, a picture) drawn
// whole, but where the selection is: there the text shows as written, so it is edited as text. Only how the text is
// drawn changes, never the text.
import { type EditorState, Facet, type Line } from "@codemirror/state";

/** Whether a range of `state`'s selection touches `from` to `to` (both ends included). */
export function touchesSelection(state: EditorState, from: number, to: number): boolean {
	return state.selection.ranges.some((range) => range.from <= to && range.to >= from);
}

/** The lines the selection is on: their marks show as written. */
export function selectedLines(state: EditorState): ReadonlySet<number> {
	const lines = new Set<number>();
	for (const range of state.selection.ranges) {
		const first = state.doc.lineAt(range.from).number;
		const last = state.doc.lineAt(range.to).number;
		for (let at = first; at <= last; at++) lines.add(at);
	}
	return lines;
}

/** Whether `line` is one the selection is on. */
export function isSelectedLine(state: EditorState, line: Line): boolean {
	return touchesSelection(state, line.from, line.to);
}

/** What Live's blocks need of the page: where a picture of the note shows from, and how a link is followed. */
export type LiveHost = {
	/** The address a picture the note names (`![](images/a.png)`, `![[a.png]]`) shows from; none: it isn't shown. */
	readonly pictureUrl: (path: string) => string | undefined;
	/** Follows a link pressed in Live (a note, a Pi link, a web address), as `gd` does. */
	readonly follow: (link: string) => void;
};

/** The page's side of Live, given by the editor (`editor.tsx`). */
export const LIVE_HOST = Facet.define<LiveHost, LiveHost>({
	combine: (given) => given[0] ?? { pictureUrl: () => undefined, follow: () => {} },
});

/** Class names Live's parts give, so the editor's theme draws them (`live-theme.ts`). */
export const LIVE = {
	/** The editor's element while Live is on. */
	root: "md-live",
	/** A heading's line, by level: `md-live-h1` … `md-live-h6`. */
	heading: (level: number) => `md-live-h${level}`,
	hidden: "md-live-hidden",
	link: "md-live-link",
	tag: "md-live-tag",
	highlight: "md-live-highlight",
	bullet: "md-live-bullet",
	checkbox: "md-live-checkbox",
	rule: "md-live-rule",
	quote: "md-live-quote",
	codeLine: "md-live-code",
	block: "md-live-block",
	picture: "md-live-picture",
} as const;
