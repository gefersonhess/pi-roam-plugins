// The prose checks in the editor (`prose.ts`'s findings): a wavy underline of its own colour for each kind, its name
// on hover. Only the lines on screen are read, each line's text once while it is unchanged; code blocks, HTML blocks
// and the frontmatter are skipped. Only how the text is drawn changes, never the text.
import { syntaxTree } from "@codemirror/language";
import type { EditorState, Extension } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate } from "@codemirror/view";
import { frontmatterIn } from "./properties-view.ts";
import { type Finding, findingsIn, type ProseKind } from "./prose.ts";

/** What a mark of each kind says on hover. */
export type ProseTitles = Readonly<Record<ProseKind, string>>;

/** The syntax nodes whose lines aren't prose. */
const NOT_PROSE = new Set(["FencedCode", "CodeBlock", "HTMLBlock", "CommentBlock", "ProcessingInstructionBlock"]);

/** The syntax nodes inside a line that aren't prose (`prose.ts` leaves most of them out already). */
const NOT_PROSE_INLINE = /^(?:InlineCode|CodeText|CodeMark|URL|Autolink|HTMLTag|Comment)$/;

/** How many lines' findings are kept: those on screen and a few screens around. */
const KEPT = 2000;

/** Each line's findings by its text, the oldest let go first. */
const known = new Map<string, readonly Finding[]>();

function findingsOf(text: string): readonly Finding[] {
	const was = known.get(text);
	if (was !== undefined) return was;
	const now = findingsIn(text);
	if (known.size >= KEPT) known.delete(known.keys().next().value ?? "");
	known.set(text, now);
	return now;
}

/** The lines of `state` from `from` to `to` that aren't prose, by number. */
function skippedIn(state: EditorState, from: number, to: number): Set<number> {
	const skipped = new Set<number>();
	const skip = (start: number, end: number) => {
		const last = state.doc.lineAt(Math.min(end, to)).number;
		for (let at = state.doc.lineAt(Math.max(start, from)).number; at <= last; at++) skipped.add(at);
	};
	const frontmatter = frontmatterIn(state);
	if (frontmatter !== undefined && frontmatter.from <= to) skip(frontmatter.from, frontmatter.to);
	syntaxTree(state).iterate({
		from,
		to,
		enter: (node) => {
			if (!NOT_PROSE.has(node.name)) return;
			skip(node.from, node.to);
			return false;
		},
	});
	return skipped;
}

/** The findings of `state` from `from` to `to`, at their places in the text. */
export function findingsBetween(state: EditorState, from: number, to: number): Finding[] {
	const tree = syntaxTree(state);
	const skipped = skippedIn(state, from, to);
	const found: Finding[] = [];
	for (let at = state.doc.lineAt(from).number; at <= state.doc.lineAt(to).number; at++) {
		if (skipped.has(at)) continue;
		const line = state.doc.line(at);
		for (const { from: start, to: end, kind } of findingsOf(line.text)) {
			if (NOT_PROSE_INLINE.test(tree.resolveInner(line.from + start, 1).name)) continue;
			found.push({ from: line.from + start, to: line.from + end, kind });
		}
	}
	return found;
}

/** The marks of the findings on screen. */
function marksOf(view: EditorView, marks: Readonly<Record<ProseKind, Decoration>>): DecorationSet {
	return Decoration.set(
		view.visibleRanges.flatMap(({ from, to }) =>
			findingsBetween(view.state, from, to).map((each) => marks[each.kind].range(each.from, each.to)),
		),
		true,
	);
}

/** The underline's colour of each kind: soft, and told apart. */
const COLOURS: Readonly<Record<ProseKind, string>> = {
	filler: "var(--semantic-color-text-secondary, #8a8a8a)",
	passive: "var(--semantic-color-border-information, #4a8fd8)",
	doubled: "var(--semantic-color-text-negative, #d05050)",
	cliche: "var(--semantic-color-text-warning, #c98a1a)",
};

/** The extension of the last titles: the same titles keep the same marks, not drawn again. */
let last: { readonly key: string; readonly made: Extension } | undefined;

/** The prose checks with these hover titles, for the editor's compartment. */
export function proseChecks(titles: ProseTitles): Extension {
	const key = JSON.stringify(titles);
	if (last?.key !== key) last = { key, made: made(titles) };
	return last.made;
}

function made(titles: ProseTitles): Extension {
	const kinds = Object.keys(COLOURS) as ProseKind[];
	const marks = Object.fromEntries(
		kinds.map((kind) => [
			kind,
			Decoration.mark({ class: `md-prose md-prose-${kind}`, attributes: { title: titles[kind] } }),
		]),
	) as Record<ProseKind, Decoration>;
	return [
		ViewPlugin.fromClass(
			class {
				decorations: DecorationSet;
				constructor(view: EditorView) {
					this.decorations = marksOf(view, marks);
				}
				update({ view, state, startState, docChanged, viewportChanged }: ViewUpdate) {
					if (docChanged || viewportChanged || syntaxTree(state) !== syntaxTree(startState))
						this.decorations = marksOf(view, marks);
				}
			},
			{ decorations: (plugin) => plugin.decorations },
		),
		EditorView.theme(
			Object.fromEntries(
				kinds.map((kind) => [
					`.md-prose-${kind}`,
					{
						textDecorationLine: "underline",
						textDecorationStyle: "wavy",
						textDecorationThickness: "1px",
						textUnderlineOffset: "3px",
						textDecorationColor: `color-mix(in srgb, ${COLOURS[kind]} 75%, transparent)`,
					},
				]),
			),
		),
	];
}
