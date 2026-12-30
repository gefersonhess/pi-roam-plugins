import { defaultKeymap, history, historyKeymap, insertNewline, insertNewlineKeepIndent } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting, syntaxTree } from "@codemirror/language";
import { search } from "@codemirror/search";
import { type EditorState, type Extension, Prec, type Range } from "@codemirror/state";
import {
	type Command,
	Decoration,
	type DecorationSet,
	EditorView,
	keymap,
	ViewPlugin,
	type ViewUpdate,
} from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { type Change, changed, type TableHere, tableAt } from "./tables.ts";
import { type Edit, isInCode, pasted, pressed, type Selected } from "./typing.ts";

const TYPED_MARK = /^[*_`]$/;
const LEVELS = 3;

export function selectedIn(state: EditorState): Selected {
	const { from: start, to: end } = state.selection.main;
	return { text: state.doc.toString(), start, end };
}

export function apply(view: EditorView, edit: Edit | undefined): boolean {
	if (edit === undefined) return false;
	const { start, end, text, select } = edit;
	view.dispatch({
		changes: { from: start, to: end, insert: text },
		selection: { anchor: select[0], head: select[1] },
		scrollIntoView: true,
		userEvent: "input",
	});
	return true;
}

export function tableIn(state: EditorState): TableHere | undefined {
	const { head } = state.selection.main;
	if (!state.doc.lineAt(head).text.trimStart().startsWith("|")) return undefined;
	const selected = selectedIn(state);
	return isInCode(selected) ? undefined : tableAt(selected.text, head);
}

/** In a table this always takes the key, also when there is no cell to go to. */
export const inTable =
	(change: Change): Command =>
	(view) => {
		const here = tableIn(view.state);
		if (here === undefined) return false;
		apply(view, changed(here, change));
		return true;
	};

export const press =
	(key: string, { isCommand = false, shift = false } = {}): Command =>
	(view) =>
		apply(view, pressed(selectedIn(view.state), { key, isCommand, shift }));

const TYPING: Extension = [
	Prec.highest(
		keymap.of([
			{ key: "Enter", run: press("Enter"), shift: insertNewline },
			{ key: "Tab", run: inTable("next"), shift: inTable("previous") },
			{ key: "Tab", run: press("Tab"), shift: press("Tab", { shift: true }) },
			...["b", "i", "k"].map((key) => ({ key: `Mod-${key}`, run: press(key, { isCommand: true }) })),
		]),
	),
	keymap.of([{ key: "Enter", run: insertNewlineKeepIndent }, ...historyKeymap, ...defaultKeymap]),
	EditorView.inputHandler.of((view, from, to, typed) => from !== to && TYPED_MARK.test(typed) && press(typed)(view)),
	EditorView.clipboardInputFilter.of((text) => text.replace(/\r\n?/g, "\n")),
	EditorView.domEventHandlers({
		paste: (event, view) => {
			const clipboard = event.clipboardData?.getData("text/plain") ?? "";
			return !view.state.readOnly && apply(view, pasted(selectedIn(view.state), clipboard));
		},
	}),
];

const LINES: Readonly<Record<string, string>> = { FencedCode: "md-code", Blockquote: "md-quote", Table: "md-table" };

/** What highlighting can't do: whole lines, a list's depth, and the words of a checked item. */
function shapesOf({ state, visibleRanges }: EditorView): DecorationSet {
	const found: Range<Decoration>[] = [];
	const isList = (name: string) => name === "BulletList" || name === "OrderedList";
	for (const { from, to } of visibleRanges) {
		let depth = 0;
		syntaxTree(state).iterate({
			from,
			to,
			enter: (node) => {
				if (isList(node.name)) depth++;
				const line = LINES[node.name];
				if (line !== undefined) {
					const last = state.doc.lineAt(Math.min(node.to, to)).number;
					for (let at = state.doc.lineAt(Math.max(node.from, from)).number; at <= last; at++)
						found.push(Decoration.line({ class: line }).range(state.doc.line(at).from));
				}
				if (node.name === "ListMark")
					found.push(Decoration.mark({ class: `md-level-${(depth - 1) % LEVELS}` }).range(node.from, node.to));
				if (node.name === "TaskMarker" && /x/i.test(state.sliceDoc(node.from, node.to))) {
					const end = state.doc.lineAt(node.to).to;
					if (end > node.to + 1) found.push(Decoration.mark({ class: "md-done" }).range(node.to + 1, end));
				}
			},
			leave: (node) => {
				if (isList(node.name)) depth--;
			},
		});
	}
	return Decoration.set(found, true);
}

const SHAPES = ViewPlugin.fromClass(
	class {
		shapes: DecorationSet;
		constructor(view: EditorView) {
			this.shapes = shapesOf(view);
		}
		update({ view, state, startState, docChanged, viewportChanged }: ViewUpdate) {
			if (docChanged || viewportChanged || syntaxTree(state) !== syntaxTree(startState))
				this.shapes = shapesOf(view);
		}
	},
	{ decorations: ({ shapes }) => shapes },
);

const COLOURS = HighlightStyle.define([
	{ tag: tags.heading1, fontSize: "1.6em", fontWeight: "bold", lineHeight: "1.35" },
	{ tag: tags.heading2, fontSize: "1.3em", fontWeight: "bold", lineHeight: "1.5" },
	{ tag: tags.heading3, fontSize: "1.1em", fontWeight: "bold" },
	{ tag: [tags.heading4, tags.heading5, tags.heading6, tags.strong], fontWeight: "bold" },
	{ tag: tags.emphasis, fontStyle: "italic" },
	{ tag: tags.strikethrough, textDecoration: "line-through" },
	{ tag: tags.link, color: "var(--semantic-color-text-link)" },
	{ tag: tags.monospace, color: "var(--semantic-color-text-code-string)" },
	{
		tag: [tags.processingInstruction, tags.url, tags.contentSeparator],
		color: "var(--semantic-color-text-secondary)",
		fontWeight: "normal",
	},
]);

const LOOKS = EditorView.theme({
	"&": { color: "var(--semantic-color-text-primary)", backgroundColor: "transparent" },
	"&.cm-focused": { outline: "none" },
	".cm-scroller": { overflowX: "auto" },
	".cm-content, .cm-line": {
		fontFamily: "var(--semantic-typography-code-primary-font-family)",
		fontSize: "var(--field-font-size)",
		lineHeight: "1.7",
	},
	// A wide table goes past this, and the other lines still wrap at it.
	".cm-content": {
		maxWidth: "100%",
		minHeight: "var(--field-height)",
		padding: "var(--field-padding)",
		caretColor: "var(--semantic-color-text-primary)",
	},
	".cm-line": { padding: "0 2px" },
	".cm-line.md-code": { backgroundColor: "var(--semantic-color-background-fill-secondary)" },
	".cm-line.md-quote": {
		borderInlineStart: "3px solid var(--semantic-color-border-primary)",
		paddingInlineStart: "10px",
	},
	".cm-line.md-table": { whiteSpace: "pre" },
	".cm-panels": { border: "none" },
	".cm-searchMatch": { backgroundColor: "var(--semantic-color-background-fill-secondary-information)" },
	".cm-searchMatch-selected": { outline: "2px solid var(--semantic-color-border-information)" },
	".md-done": { textDecoration: "line-through", color: "var(--semantic-color-text-secondary)" },
	".md-level-0, .md-level-0 *": { color: "var(--semantic-color-text-link)", fontWeight: "bold" },
	".md-level-1, .md-level-1 *": { color: "var(--semantic-color-text-negative)", fontWeight: "bold" },
	".md-level-2, .md-level-2 *": { color: "var(--semantic-color-text-positive)", fontWeight: "bold" },
});

/** Markdown that takes shape as it is typed, with its marks in sight. */
export const WRITING: Extension = [
	TYPING,
	history(),
	EditorView.lineWrapping,
	markdown({ base: markdownLanguage, addKeymap: false, completeHTMLTags: false }),
	syntaxHighlighting(COLOURS),
	SHAPES,
	LOOKS,
	// The page has the fields to search with, but matches only show while there is a panel.
	search({
		top: true,
		createPanel: () => ({ dom: document.createElement("div") }),
		scrollToMatch: ({ from }) => EditorView.scrollIntoView(from, { y: "center" }),
	}),
	EditorView.contentAttributes.of({ spellcheck: "true", autocorrect: "on", autocapitalize: "sentences" }),
];
