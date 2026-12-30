// The editor's writing modes: typewriter (the cursor's line kept in the middle of the pane as you type and move), and
// focus (every paragraph but the cursor's faded). And the note's counts for the bar: words and reading time, of the
// text people read (no frontmatter, no code blocks).
import { type EditorState, type Extension, RangeSetBuilder } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { withoutFrontmatter } from "./outline.ts";

/** Words read a minute: an average reader's. */
const WORDS_A_MINUTE = 230;

/** A text's counts: its words, and the minutes they take to read (at least one when there are words). */
export type Counts = { readonly words: number; readonly minutes: number };

/** The counts of note `markdown`: its words outside the frontmatter, code blocks and Markdown's marks. */
export function countsOf(markdown: string): Counts {
	const read = withoutFrontmatter(markdown)
		.replace(/^(```|~~~)[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, " ")
		.replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1")
		.replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, "$2")
		.replace(/<[^>]+>/g, " ")
		.replace(/[#>*_`~|\-=]+/g, " ");
	const words = read.match(/[\p{L}\p{N}][\p{L}\p{N}'’.-]*/gu)?.length ?? 0;
	return { words, minutes: words === 0 ? 0 : Math.max(1, Math.round(words / WORDS_A_MINUTE)) };
}

/** Typewriter: after each move or edit of the person's, the cursor's line goes to the middle of what shows. */
export const TYPEWRITER: Extension = EditorView.updateListener.of((update) => {
	if (!update.view.hasFocus || !(update.selectionSet || update.docChanged)) return;
	if (
		!update.transactions.some(
			(each) =>
				each.isUserEvent("input") ||
				each.isUserEvent("delete") ||
				each.isUserEvent("select") ||
				each.selection !== undefined,
		)
	)
		return;
	const head = update.state.selection.main.head;
	// After the update: no dispatch inside one.
	requestAnimationFrame(() => update.view.dispatch({ effects: EditorView.scrollIntoView(head, { y: "center" }) }));
});

/** The lines of the paragraph the cursor is in: its non-blank lines around it (the blank line it is on, alone). */
export function paragraphAt(state: EditorState): { readonly first: number; readonly last: number } {
	const { doc } = state;
	const here = doc.lineAt(state.selection.main.head).number;
	const blank = (at: number) => doc.line(at).text.trim() === "";
	if (blank(here)) return { first: here, last: here };
	let first = here;
	while (first > 1 && !blank(first - 1)) first--;
	let last = here;
	while (last < doc.lines && !blank(last + 1)) last++;
	return { first, last };
}

/** Every visible line but those of the cursor's paragraph, faded. */
function fadedOf(view: EditorView): DecorationSet {
	const { state } = view;
	const { first, last } = paragraphAt(state);
	const builder = new RangeSetBuilder<Decoration>();
	for (const { from, to } of view.visibleRanges)
		for (let at = state.doc.lineAt(from).number; at <= state.doc.lineAt(to).number; at++)
			if (at < first || at > last) builder.add(state.doc.line(at).from, state.doc.line(at).from, FADED);
	return builder.finish();
}

const FADED = Decoration.line({ class: "md-faded" });

/** Focus: the paragraph being written stands out, the rest fades. */
export const FOCUS: Extension = [
	ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;
			constructor(view: EditorView) {
				this.decorations = fadedOf(view);
			}
			update(update: ViewUpdate) {
				if (update.docChanged || update.selectionSet || update.viewportChanged)
					this.decorations = fadedOf(update.view);
			}
		},
		{ decorations: (plugin) => plugin.decorations },
	),
	EditorView.theme({ ".md-faded": { opacity: "0.35", transition: "opacity 120ms ease" } }),
];
