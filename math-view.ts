// The Write view's simple inline formulas: each `$…$` that reads as symbols (`math-symbols.ts`) drawn as them while the
// selection is elsewhere on its line, and as written while it is on that line, so it is edited as text. Code is left as
// written. The file's text never changes.
import { syntaxTree } from "@codemirror/language";
import { type Extension, RangeSetBuilder } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate, WidgetType } from "@codemirror/view";
import { formulasIn } from "./math-symbols.ts";

/** A formula's symbols, in place of its TeX. */
class Symbols extends WidgetType {
	readonly text: string;
	constructor(text: string) {
		super();
		this.text = text;
	}
	override eq(other: Symbols): boolean {
		return other.text === this.text;
	}
	override toDOM(): HTMLElement {
		const span = document.createElement("span");
		span.className = "md-math";
		span.textContent = this.text;
		return span;
	}
}

/** The decorations of `view`'s visible lines, but on the lines the selection is on. */
function formulasOf(view: EditorView): DecorationSet {
	const { state } = view;
	const busy = new Set(
		state.selection.ranges.flatMap((range) => {
			const lines: number[] = [];
			for (let at = state.doc.lineAt(range.from).number; at <= state.doc.lineAt(range.to).number; at++)
				lines.push(at);
			return lines;
		}),
	);
	const builder = new RangeSetBuilder<Decoration>();
	const tree = syntaxTree(state);
	for (const { from, to } of view.visibleRanges) {
		for (let at = state.doc.lineAt(from).number; at <= state.doc.lineAt(to).number; at++) {
			if (busy.has(at)) continue;
			const line = state.doc.line(at);
			for (const formula of formulasIn(line.text)) {
				const start = line.from + formula.from;
				const name = tree.resolveInner(start, 1).name;
				if (/Code|CodeText|CodeMark|FencedCode|InlineCode/.test(name)) continue;
				builder.add(start, line.from + formula.to, Decoration.replace({ widget: new Symbols(formula.text) }));
			}
		}
	}
	return builder.finish();
}

/** The formulas drawn (see the file's head), and their look. */
export const MATH: Extension = [
	ViewPlugin.fromClass(
		class {
			decorations: DecorationSet;
			constructor(view: EditorView) {
				this.decorations = formulasOf(view);
			}
			update(update: ViewUpdate) {
				if (update.docChanged || update.selectionSet || update.viewportChanged)
					this.decorations = formulasOf(update.view);
			}
		},
		{ decorations: (plugin) => plugin.decorations },
	),
	EditorView.theme({ ".md-math": { fontStyle: "italic", color: "var(--semantic-color-text-primary)" } }),
];
