// Live's blocks: each table, code fence (diagrams, formulas and Jira blocks among them), display formula (`$$…$$`),
// HTML block and picture alone on its line drawn whole while the selection doesn't touch it, and shown as written
// while it does, so it is edited as text. The blocks are drawn by Elanor's Markdown, as the preview draws them, in
// React portals (`live-portals.tsx`) into the widgets' elements; pictures are drawn here. Block decorations must come
// from a state field, as the frontmatter's table does (`properties-view.ts`).
import { syntaxTree } from "@codemirror/language";
import {
	EditorSelection,
	EditorState,
	type Extension,
	type Range,
	StateField,
	type Transaction,
	type TransactionSpec,
} from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import { LIVE, LIVE_HOST, touchesSelection } from "./live-shared.ts";
import { frontmatterOf } from "./properties.ts";

/** What a block is: how it is drawn and how tall it is guessed to be. */
export type BlockKind = "table" | "code" | "diagram" | "math" | "jira" | "html" | "picture";

/** A block of the note, from the start of its first line to the end of its last. */
export type LiveBlock = {
	readonly kind: BlockKind;
	readonly from: number;
	readonly to: number;
	/** Its text as written, what Markdown draws. */
	readonly source: string;
	/** A code fence's language, in lower case (`""` for none). */
	readonly language?: string;
	/** A picture's path as written (`images/a.png`, `a.png` of `![[a.png]]`) and its description. */
	readonly picture?: { readonly path: string; readonly alt: string };
};

/** The fence languages Elanor draws as diagrams. */
const DIAGRAMS = new Set(["mermaid"]);

/** The nodes a block isn't looked for in: code, and HTML, whose text is not Markdown. */
const CODE = new Set(["FencedCode", "CodeBlock", "HTMLBlock", "CommentBlock", "ProcessingInstructionBlock"]);

/** A picture alone on its line: `![alt](src "title")`, the address in `<…>` or not. */
const PICTURE = /^!\[([^\]\n]*)\]\(\s*(<[^>\n]*>|[^\s)]+)(?:\s+(?:"[^"\n]*"|'[^'\n]*'|\([^)\n]*\)))?\s*\)$/;

/** An embedded picture alone on its line, Obsidian's way: `![[a.png]]`, `![[a.png|300]]`, `![[a.png|alt]]`. */
const EMBED = /^!\[\[([^\]|\n]+\.(?:png|jpe?g|gif|webp|svg|bmp|avif))(?:\|([^\]\n]*))?\]\]$/i;

/** The first line of a display formula: `$$` and maybe the formula and its closing `$$`. */
const MATH_OPENS = /^\$\$/;

/** A parsed text and its nodes (Lezer's, whose package isn't one of the plugin's own). */
type Tree = ReturnType<typeof syntaxTree>;
type SyntaxNode = ReturnType<Tree["resolveInner"]>;

/** Whether `at` is in code or HTML in `tree`. */
function inCode(tree: Tree, at: number): boolean {
	for (let node: SyntaxNode | null = tree.resolveInner(at, 1); node !== null; node = node.parent)
		if (CODE.has(node.name)) return true;
	return false;
}

/** The whole lines from `from` to `to`, if nothing but blanks is beside them there (not in a quote, say). */
function linesOf(state: EditorState, from: number, to: number): { from: number; to: number } | undefined {
	// A node that ends just past a line break ends on the line before.
	const end = to > from && state.doc.sliceString(to - 1, to) === "\n" ? to - 1 : to;
	const first = state.doc.lineAt(from);
	const last = state.doc.lineAt(end);
	if (state.doc.sliceString(first.from, from).trim() !== "") return undefined;
	if (state.doc.sliceString(end, last.to).trim() !== "") return undefined;
	return { from: first.from, to: last.to };
}

/** The end of the frontmatter, if the note has one: no block is looked for in it. */
function frontmatterEnd(state: EditorState): number {
	const { doc } = state;
	if (doc.lines < 2 || !/^---[ \t]*$/.test(doc.line(1).text)) return -1;
	return frontmatterOf(doc.sliceString(0, Math.min(doc.length, 65536)))?.to ?? -1;
}

/** The kind of a fence whose info string starts with `language`. */
function fenceKind(language: string): BlockKind {
	if (DIAGRAMS.has(language)) return "diagram";
	if (language === "math") return "math";
	if (language === "jira") return "jira";
	return "code";
}

/** The blocks last found, by text and parse: a move of the cursor doesn't look for them again. */
let last: { readonly doc: unknown; readonly tree: Tree; readonly blocks: readonly LiveBlock[] } | undefined;

/** The blocks of `state`'s text (as far as it is parsed), in order. */
export function blocksOf(state: EditorState): readonly LiveBlock[] {
	const tree = syntaxTree(state);
	if (last?.doc === state.doc && last.tree === tree) return last.blocks;
	const blocks = findBlocks(state, tree);
	last = { doc: state.doc, tree, blocks };
	return blocks;
}

function findBlocks(state: EditorState, tree: Tree): LiveBlock[] {
	const after = frontmatterEnd(state);
	const found: LiveBlock[] = [];
	const add = (kind: BlockKind, from: number, to: number, more?: Partial<LiveBlock>) => {
		const lines = linesOf(state, from, to);
		if (lines === undefined || lines.from <= after) return;
		found.push({ kind, ...lines, source: state.doc.sliceString(lines.from, lines.to), ...more });
	};
	tree.iterate({
		enter: (node) => {
			if (node.name === "Table") add("table", node.from, node.to);
			else if (node.name === "HTMLBlock") add("html", node.from, node.to);
			else if (node.name === "FencedCode") {
				const info = node.node.getChild("CodeInfo");
				const language = info === null ? "" : state.doc.sliceString(info.from, info.to).trim().toLowerCase();
				add(fenceKind(language.split(/\s/)[0] ?? ""), node.from, node.to, { language });
			} else if (node.name === "Paragraph") paragraphBlocks(state, node.from, node.to, add);
			else return !CODE.has(node.name);
			return false;
		},
	});
	return found.sort((a, b) => a.from - b.from);
}

/** The pictures and display formulas in the paragraph from `from` to `to`, each on lines of its own. */
function paragraphBlocks(
	state: EditorState,
	from: number,
	to: number,
	add: (kind: BlockKind, from: number, to: number, more?: Partial<LiveBlock>) => void,
): void {
	const { doc } = state;
	const tree = syntaxTree(state);
	const last = doc.lineAt(to).number;
	for (let at = doc.lineAt(from).number; at <= last; at++) {
		const line = doc.line(at);
		const text = line.text.trim();
		const start = line.from + line.text.indexOf(text);
		if (text === "" || inCode(tree, start)) continue;
		const picture = PICTURE.exec(text);
		if (picture !== null) {
			const path = (picture[2] ?? "").replace(/^<|>$/g, "");
			add("picture", start, start + text.length, { picture: { path, alt: picture[1] ?? "" } });
			continue;
		}
		const embed = EMBED.exec(text);
		if (embed !== null) {
			const alt = embed[2] !== undefined && !/^\d+(x\d+)?$/.test(embed[2]) ? embed[2] : "";
			add("picture", start, start + text.length, { picture: { path: embed[1] ?? "", alt } });
			continue;
		}
		if (MATH_OPENS.test(text)) {
			// One line (`$$x$$`) or up to the line that ends in `$$`, within the paragraph.
			let end = at;
			if (text.length < 4 || !text.endsWith("$$"))
				for (end = at + 1; end <= last && !doc.line(end).text.trim().endsWith("$$"); end++);
			if (end > last) continue;
			add("math", start, doc.line(end).to);
			at = end;
		}
	}
}

/** Whether `block` shows as written in `state`: the selection touches it. */
export function isRevealed(state: EditorState, block: LiveBlock): boolean {
	return touchesSelection(state, block.from, block.to);
}

/** The blocks `state` draws: those the selection doesn't touch (pictures only when the page can show them). */
export function drawnBlocks(state: EditorState, pictureUrl = state.facet(LIVE_HOST).pictureUrl): LiveBlock[] {
	return blocksOf(state).filter(
		(block) =>
			!isRevealed(state, block) && (block.picture === undefined || pictureUrl(block.picture.path) !== undefined),
	);
}

/** A block's guessed height, before it is drawn and measured, so the scroll doesn't jump. */
export function heightOf(block: LiveBlock): number {
	const lines = block.source.split("\n").length;
	switch (block.kind) {
		case "picture":
			return 240;
		case "diagram":
			return 280;
		case "math":
			return 56;
		case "table":
			return Math.max(1, lines - 1) * 34 + 16;
		case "code":
		case "jira":
			return Math.max(1, lines - 1) * 21 + 40;
		case "html":
			return lines * 24;
	}
}

// The portals' store: each widget's element registered with the view it is in and the source it draws, and the
// `LivePortals` of that view (`live-portals.tsx`) told, so it draws one portal per element.

/** A widget's element and the Markdown it draws. */
export type Slot = { readonly key: number; readonly element: HTMLElement; readonly source: string };

const slots = new WeakMap<EditorView, readonly Slot[]>();
const listeners = new WeakMap<EditorView, Set<() => void>>();
/** The view each element was drawn in: once out of the editor, an element no longer finds it. */
const viewOf = new WeakMap<HTMLElement, EditorView>();
let keys = 0;

function changed(view: EditorView, next: readonly Slot[]): void {
	slots.set(view, next);
	for (const listener of listeners.get(view) ?? []) listener();
}

const NONE: readonly Slot[] = [];

/** The store `LivePortals` reads (as `useSyncExternalStore` wants it). */
export const LIVE_SLOTS = {
	/** The elements of `view`'s drawn blocks; the same array until one comes or goes. */
	of: (view: EditorView): readonly Slot[] => slots.get(view) ?? NONE,
	/** Calls `listener` when `view`'s elements change; gives what stops it. */
	subscribe: (view: EditorView, listener: () => void): (() => void) => {
		const each = listeners.get(view) ?? new Set();
		listeners.set(view, each);
		each.add(listener);
		return () => each.delete(listener);
	},
	/** `element` draws `source` in `view`. */
	add: (view: EditorView, element: HTMLElement, source: string): void => {
		keys += 1;
		viewOf.set(element, view);
		changed(view, [...LIVE_SLOTS.of(view), { key: keys, element, source }]);
	},
	/** `element` is gone from its view. */
	remove: (element: HTMLElement): void => {
		const view = viewOf.get(element);
		if (view === undefined) return;
		viewOf.delete(element);
		const kept = LIVE_SLOTS.of(view).filter((slot) => slot.element !== element);
		if (kept.length !== LIVE_SLOTS.of(view).length) changed(view, kept);
	},
};

/** What a press on a widget leaves to the widget: links, buttons and fields in it. */
const OWN_PRESSES = "a[href], button, input, select, textarea, summary, label, [role='button']";

/** Presses on `element`: the cursor at its block's start (so it shows as written), links followed. */
function pressable(view: EditorView, element: HTMLElement): void {
	element.addEventListener("mousedown", (event) => {
		if (event.button !== 0) return;
		const target = event.target instanceof Element ? event.target : null;
		if (target?.closest(OWN_PRESSES)) return;
		event.preventDefault();
		const at = view.posAtDOM(element);
		view.focus();
		view.dispatch({ selection: { anchor: Math.min(at, view.state.doc.length) }, scrollIntoView: true });
	});
	element.addEventListener("click", (event) => {
		const target = event.target instanceof Element ? event.target : null;
		const link = target?.closest<HTMLAnchorElement>("a[href]");
		if (link === null || link === undefined || event.button !== 0) return;
		event.preventDefault();
		view.state.facet(LIVE_HOST).follow(link.getAttribute("href") ?? "");
	});
}

/** A block drawn by Markdown, in a portal. */
class BlockWidget extends WidgetType {
	readonly block: LiveBlock;
	constructor(block: LiveBlock) {
		super();
		this.block = block;
	}
	/** The same source draws the same: an unchanged block isn't drawn again as the text around it changes. */
	override eq(other: BlockWidget): boolean {
		return other.block.kind === this.block.kind && other.block.source === this.block.source;
	}
	override toDOM(view: EditorView): HTMLElement {
		const element = document.createElement("div");
		element.className = LIVE.block;
		element.dataset.kind = this.block.kind;
		pressable(view, element);
		LIVE_SLOTS.add(view, element, this.block.source);
		return element;
	}
	override destroy(element: HTMLElement): void {
		LIVE_SLOTS.remove(element);
	}
	override ignoreEvent(): boolean {
		return true;
	}
	override get estimatedHeight(): number {
		return heightOf(this.block);
	}
}

/** A picture, from the address the page gives its path. */
class PictureWidget extends WidgetType {
	readonly block: LiveBlock;
	readonly url: string;
	constructor(block: LiveBlock, url: string) {
		super();
		this.block = block;
		this.url = url;
	}
	override eq(other: PictureWidget): boolean {
		return other.url === this.url && other.block.source === this.block.source;
	}
	override toDOM(view: EditorView): HTMLElement {
		const element = document.createElement("div");
		element.className = `${LIVE.block} ${LIVE.picture}`;
		element.dataset.kind = "picture";
		const picture = document.createElement("img");
		picture.src = this.url;
		picture.alt = this.block.picture?.alt ?? "";
		picture.style.maxWidth = "100%";
		picture.style.height = "auto";
		picture.style.display = "block";
		// Its height is known once it loads.
		picture.addEventListener("load", () => view.requestMeasure());
		element.append(picture);
		pressable(view, element);
		return element;
	}
	override ignoreEvent(): boolean {
		return true;
	}
	override get estimatedHeight(): number {
		return heightOf(this.block);
	}
}

/** How `state` draws its blocks. */
function drawnIn(state: EditorState): DecorationSet {
	const { pictureUrl } = state.facet(LIVE_HOST);
	const drawn: Range<Decoration>[] = [];
	for (const block of drawnBlocks(state, pictureUrl)) {
		const url = block.picture === undefined ? undefined : pictureUrl(block.picture.path);
		const widget = url === undefined ? new BlockWidget(block) : new PictureWidget(block, url);
		drawn.push(Decoration.replace({ widget, block: true }).range(block.from, block.to));
	}
	return Decoration.set(drawn);
}

const DRAWN = StateField.define<DecorationSet>({
	create: drawnIn,
	update: (drawn, transaction) =>
		transaction.docChanged ||
		transaction.selection !== undefined ||
		syntaxTree(transaction.state) !== syntaxTree(transaction.startState) ||
		transaction.state.facet(LIVE_HOST) !== transaction.startState.facet(LIVE_HOST)
			? drawnIn(transaction.state)
			: drawn,
	provide: (field) => EditorView.decorations.from(field),
});

/**
 * Where a move of the cursor from `from` to `to` lands instead, if it crosses a drawn block of `state` from the line
 * just above it to the line just below it (or back): on the block's first line going down, its last going up, so the
 * block shows as written, as `j` and `k` onto it should. Moves that go elsewhere stay as they are.
 */
export function stopAtBlock(state: EditorState, from: number, to: number): number | undefined {
	const { doc } = state;
	const was = doc.lineAt(from).number;
	const now = doc.lineAt(to).number;
	if (Math.abs(now - was) < 2) return undefined;
	for (const block of drawnBlocks(state)) {
		const first = doc.lineAt(block.from).number;
		const last = doc.lineAt(block.to).number;
		if (was === first - 1 && now === last + 1) return block.from;
		if (was === last + 1 && now === first - 1) return doc.line(last).from;
	}
	return undefined;
}

/** A cursor moved by keys over a drawn block stops on it (`stopAtBlock`). */
const STOPS = EditorState.transactionFilter.of((transaction: Transaction): Transaction | readonly TransactionSpec[] => {
	const { selection, startState } = transaction;
	if (selection === undefined || transaction.docChanged || transaction.isUserEvent("select.pointer"))
		return transaction;
	const before = startState.selection;
	if (selection.ranges.length !== 1 || before.ranges.length !== 1) return transaction;
	// Vim's Normal mode and plain moves: a cursor, not a selection being made.
	if (!selection.main.empty || !before.main.empty) return transaction;
	const at = stopAtBlock(startState, before.main.head, selection.main.head);
	if (at === undefined) return transaction;
	return [
		transaction,
		{ selection: EditorSelection.cursor(at), scrollIntoView: transaction.scrollIntoView, sequential: true },
	];
});

/** Live's blocks (see the file's head). */
export const liveBlocks: Extension = [DRAWN, STOPS];
