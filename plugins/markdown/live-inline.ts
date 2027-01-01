// Live's inline drawing: the Markdown's marks of each line hidden (a heading's `#`, emphasis, a link's brackets and
// address, a quote's `>`), a list's marks drawn as bullets and checkboxes, a rule as a line, and wikilinks, tags,
// highlights and callouts given their look. On a line the selection is on, the marks show as written, so it is edited
// as text; the line keeps its look (a heading stays big). Nothing is hidden in code, in the frontmatter or in HTML. The
// text never changes by being drawn; a checkbox's press ticks it in the text.
//
// The builder (`inlineRanges`) says what to draw from the state alone, so it is tested without a page; the plugin
// (`liveInline`) turns that into decorations over the visible lines.
import { syntaxTree } from "@codemirror/language";
import { type EditorState, type Extension, type Range, RangeSet } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, ViewPlugin, type ViewUpdate, WidgetType } from "@codemirror/view";
import { LIVE, LIVE_HOST, selectedLines, touchesSelection } from "./live-shared.ts";
import { linkAt } from "./note-edits.ts";
import { frontmatterOf } from "./properties.ts";

/** A node of the syntax tree. */
type SyntaxNode = ReturnType<ReturnType<typeof syntaxTree>["resolveInner"]>;

/** Class names of a callout's parts; the line carries `data-callout` with its kind. */
export const CALLOUT = {
	line: "md-live-callout",
	kind: "md-live-callout-kind",
	title: "md-live-callout-title",
} as const;

/** A range of text drawn as nothing. */
export type Hidden = { readonly from: number; readonly to: number };

/** A range of text given a look; a link's carries what it links to (as `gd` reads it). */
export type Marked = { readonly from: number; readonly to: number; readonly className: string; readonly link?: string };

/** A range of text drawn as a widget in its place. */
export type Drawn =
	| { readonly from: number; readonly to: number; readonly kind: "bullet"; readonly depth: number }
	| { readonly from: number; readonly to: number; readonly kind: "checkbox"; readonly checked: boolean }
	| { readonly from: number; readonly to: number; readonly kind: "rule" };

/** A class for a whole line (by its start); a callout's lines carry its kind too. */
export type LineClass = { readonly at: number; readonly className: string; readonly callout?: string };

/** What Live draws inline over a range of the text. */
export type InlineRanges = {
	readonly hide: readonly Hidden[];
	readonly marks: readonly Marked[];
	readonly widgets: readonly Drawn[];
	readonly lineClasses: readonly LineClass[];
};

/** Nodes whose insides are left as written. */
const AS_WRITTEN = new Set([
	"FencedCode",
	"CodeBlock",
	"HTMLBlock",
	"CommentBlock",
	"ProcessingInstructionBlock",
	"LinkReference",
]);

/** Nodes the regular expressions (wikilinks, tags, highlights) don't look in. */
const NOT_SCANNED = new Set([...AS_WRITTEN, "InlineCode", "HTMLTag", "Comment", "URL", "Autolink", "Image"]);

const WIKILINK = /(!?)\[\[([^[\]\n|]+)(?:\|([^[\]\n]*))?\]\]/g;
/** `==text==`, the text not starting or ending with a space. */
const HIGHLIGHT = /==([^=\s](?:[^=\n]*[^=\s])?)==/g;
/** A tag as Obsidian reads one: after a space or the line's start, not only digits. */
const TAG = /(^|\s)(#[\p{L}\p{N}_/-]*[\p{L}_/-][\p{L}\p{N}_/-]*)/gu;
const CALLOUT_HEAD = /^((?:[ \t]*>[ \t]?)+)\[!([A-Za-z][\w-]*)\]([+-]?)[ \t]*(.*)$/;

/** How far into the text a frontmatter is looked for, as the properties table does. */
const LOOKS_AT = 65536;

/**
 * What Live draws inline between `from` and `to` of `state` (whole lines), with the marks of `selected` lines shown as
 * written.
 */
export function inlineRanges(
	state: EditorState,
	from: number,
	to: number,
	selected: ReadonlySet<number> = selectedLines(state),
): InlineRanges {
	const { doc } = state;
	const hide: Hidden[] = [];
	const marks: Marked[] = [];
	const widgets: Drawn[] = [];
	const lineClasses: LineClass[] = [];
	const lined = new Set<string>();
	const lineClass = (at: number, className: string, callout?: string) => {
		const key = `${at} ${className}`;
		if (lined.has(key)) return;
		lined.add(key);
		lineClasses.push(callout === undefined ? { at, className } : { at, className, callout });
	};
	const shown = (at: number) => selected.has(doc.lineAt(at).number);
	const hidden = (start: number, end: number) => {
		if (end > start && !shown(start)) hide.push({ from: start, to: end });
	};
	// Spaces and tabs from `at` on its line.
	const spacesAfter = (at: number) => {
		const line = doc.lineAt(at);
		let end = at;
		while (end < line.to && /[ \t]/.test(doc.sliceString(end, end + 1))) end++;
		return end;
	};
	const linkOf = (at: number) => {
		const line = doc.lineAt(at);
		return linkAt(line.text, at - line.from);
	};

	const frontmatter = frontmatterOf(doc.sliceString(0, Math.min(doc.length, LOOKS_AT)));
	const body = frontmatter?.body ?? 0;
	const start = Math.max(doc.lineAt(Math.max(0, from)).from, body);
	const end = doc.lineAt(Math.min(to, doc.length)).to;
	// Ranges the regular expressions don't look in.
	const skipped: Hidden[] = [];

	if (start <= end)
		syntaxTree(state).iterate({
			from: start,
			to: end,
			enter: (ref) => {
				const { name } = ref;
				if (ref.to < body || (ref.from < body && name !== "Document")) return false;
				if (NOT_SCANNED.has(name)) skipped.push({ from: ref.from, to: ref.to });
				if (AS_WRITTEN.has(name) || name === "Image") return false;
				const node = ref.node;
				switch (name) {
					case "ATXHeading1":
					case "ATXHeading2":
					case "ATXHeading3":
					case "ATXHeading4":
					case "ATXHeading5":
					case "ATXHeading6":
						lineClass(doc.lineAt(ref.from).from, LIVE.heading(Number(name.slice(-1))));
						return;
					case "SetextHeading1":
					case "SetextHeading2": {
						const last = doc.lineAt(ref.to).number;
						for (let at = doc.lineAt(ref.from).number; at < last; at++)
							if (inside(doc.line(at).from)) lineClass(doc.line(at).from, LIVE.heading(Number(name.slice(-1))));
						return;
					}
					case "HeaderMark": {
						const parent = node.parent?.name ?? "";
						if (parent.startsWith("Setext")) hidden(ref.from, ref.to);
						else if (ref.from === doc.lineAt(ref.from).from || ref.from === node.parent?.from)
							// The opening `#`s and the spaces after them.
							hidden(ref.from, Math.min(spacesAfter(ref.to), node.parent?.to ?? ref.to));
						else hidden(spacesBefore(ref.from, node.parent?.from ?? ref.from), ref.to);
						return;
					}
					case "EmphasisMark":
					case "StrikethroughMark":
						hidden(ref.from, ref.to);
						return;
					case "CodeMark":
						if (node.parent?.name === "InlineCode") hidden(ref.from, ref.to);
						return;
					case "Escape":
						hidden(ref.from, ref.from + 1);
						return;
					case "Link":
						link(node);
						return;
					case "Autolink": {
						const url = node.getChild("URL");
						if (url === null) return;
						hidden(ref.from, url.from);
						hidden(url.to, ref.to);
						marks.push({
							from: url.from,
							to: url.to,
							className: LIVE.link,
							link: doc.sliceString(url.from, url.to),
						});
						return false;
					}
					case "URL":
						// A bare address (one in a link is drawn with its link).
						if (node.parent?.name !== "Link")
							marks.push({
								from: ref.from,
								to: ref.to,
								className: LIVE.link,
								link: doc.sliceString(ref.from, ref.to),
							});
						return;
					case "ListMark":
						listMark(node);
						return;
					case "TaskMarker":
						return;
					case "Blockquote":
						blockquote(node);
						return;
					case "QuoteMark":
						hidden(ref.from, spacesAfter(ref.to) > ref.to ? ref.to + 1 : ref.to);
						return;
					case "HorizontalRule":
						if (!shown(ref.from)) widgets.push({ from: ref.from, to: ref.to, kind: "rule" });
						return;
				}
			},
		});

	function inside(at: number): boolean {
		return at >= start && at <= end;
	}

	function spacesBefore(at: number, limit: number): number {
		let begin = at;
		while (begin > limit && /[ \t]/.test(doc.sliceString(begin - 1, begin))) begin--;
		return begin;
	}

	// `[text](url "title")`: only the text, as a link. Reference links and `[x]` alone are left as written.
	function link(node: SyntaxNode): void {
		if (node.getChild("URL") === null) return;
		skipped.push({ from: node.from, to: node.to });
		const closing = node.getChildren("LinkMark").find((mark) => doc.sliceString(mark.from, mark.to) === "]");
		if (closing === undefined || closing.from <= node.from + 1) return;
		hidden(node.from, node.from + 1);
		hidden(closing.from, node.to);
		const target = linkOf(node.from);
		marks.push({
			from: node.from + 1,
			to: closing.from,
			className: LIVE.link,
			...(target !== undefined && { link: target }),
		});
	}

	// A bullet's mark drawn as a bullet by its depth; a task's mark drawn as a checkbox (the bullet hidden). Both show
	// as written while the selection touches them.
	function listMark(mark: SyntaxNode): void {
		const item = mark.parent;
		const list = item?.parent;
		if (item == null || list == null) return;
		const task = item.getChild("Task")?.getChild("TaskMarker") ?? null;
		const reach = task?.to ?? mark.to;
		if (touchesSelection(state, mark.from, reach)) return;
		const bullet = list.name === "BulletList";
		if (task !== null) {
			if (bullet) hide.push({ from: mark.from, to: Math.min(spacesAfter(mark.to), task.from) });
			const checked = /x/i.test(doc.sliceString(task.from, task.to));
			widgets.push({ from: task.from, to: task.to, kind: "checkbox", checked });
			return;
		}
		if (!bullet) return;
		let depth = 0;
		for (let up: SyntaxNode | null = list.parent; up !== null; up = up.parent)
			if (up.name === "BulletList" || up.name === "OrderedList") depth++;
		widgets.push({ from: mark.from, to: mark.to, kind: "bullet", depth });
	}

	// A quote's lines; a callout's too, its kind as a label and its title styled.
	function blockquote(node: SyntaxNode): void {
		const first = doc.lineAt(node.from);
		const head = CALLOUT_HEAD.exec(first.text);
		const kind = head?.[2]?.toLowerCase();
		const last = doc.lineAt(node.to).number;
		for (let at = first.number; at <= last; at++) {
			const line = doc.line(at);
			if (!inside(line.from)) continue;
			lineClass(line.from, LIVE.quote);
			if (kind !== undefined) lineClass(line.from, CALLOUT.line, kind);
		}
		if (head === undefined || head === null || kind === undefined || !inside(first.from)) return;
		const open = first.from + (head[1]?.length ?? 0);
		const kindEnd = open + 2 + (head[2]?.length ?? 0);
		const headEnd = kindEnd + 1 + (head[3]?.length ?? 0);
		hidden(open, open + 2);
		marks.push({ from: open + 2, to: kindEnd, className: CALLOUT.kind });
		hidden(kindEnd, headEnd);
		skipped.push({ from: open, to: headEnd });
		const title = head[4] ?? "";
		if (title !== "") marks.push({ from: first.to - title.length, to: first.to, className: CALLOUT.title });
	}

	// Wikilinks, highlights and tags: not parsed as Markdown, found on each line outside code, HTML and links.
	const isSkipped = (a: number, b: number) => skipped.some((range) => range.from < b && range.to > a);
	if (start <= end)
		for (let at = doc.lineAt(start).number; at <= doc.lineAt(end).number; at++) {
			const line = doc.line(at);
			const taken: Hidden[] = [];
			const free = (a: number, b: number) =>
				!isSkipped(a, b) && !taken.some((range) => range.from < b && range.to > a);
			for (const found of line.text.matchAll(WIKILINK)) {
				const a = line.from + (found.index ?? 0);
				const b = a + found[0].length;
				if (!free(a, b)) continue;
				taken.push({ from: a, to: b });
				// `![[embed]]` is a block's (pictures) or left as written.
				if (found[1] === "!") continue;
				const alias = found[3];
				const textFrom = alias === undefined ? a + 2 : b - 2 - alias.length;
				if (textFrom >= b - 2) continue;
				hidden(a, textFrom);
				hidden(b - 2, b);
				const target = linkAt(line.text, a + 2 - line.from);
				marks.push({
					from: textFrom,
					to: b - 2,
					className: LIVE.link,
					...(target !== undefined && { link: target }),
				});
			}
			for (const found of line.text.matchAll(HIGHLIGHT)) {
				const a = line.from + (found.index ?? 0);
				const b = a + found[0].length;
				if (!free(a, b)) continue;
				taken.push({ from: a, to: b });
				hidden(a, a + 2);
				hidden(b - 2, b);
				marks.push({ from: a + 2, to: b - 2, className: LIVE.highlight });
			}
			for (const found of line.text.matchAll(TAG)) {
				const a = line.from + (found.index ?? 0) + (found[1]?.length ?? 0);
				const b = a + (found[2]?.length ?? 0);
				if (!free(a, b)) continue;
				// A heading's `#` is followed by a space, so it isn't a tag; one inside a heading's words is.
				marks.push({ from: a, to: b, className: LIVE.tag });
			}
		}

	return { hide, marks, widgets, lineClasses };
}

/** A list's bullet. */
class Bullet extends WidgetType {
	readonly depth: number;
	constructor(depth: number) {
		super();
		this.depth = depth;
	}
	override eq(other: Bullet): boolean {
		return other.depth === this.depth;
	}
	override toDOM(): HTMLElement {
		const span = document.createElement("span");
		span.className = LIVE.bullet;
		span.dataset.depth = String(this.depth);
		span.textContent = ["•", "◦", "▪"][this.depth % 3] ?? "•";
		span.setAttribute("aria-hidden", "true");
		return span;
	}
}

/** A task's box: a press ticks or clears it in the text. */
class Checkbox extends WidgetType {
	readonly checked: boolean;
	constructor(checked: boolean) {
		super();
		this.checked = checked;
	}
	override eq(other: Checkbox): boolean {
		return other.checked === this.checked;
	}
	override toDOM(view: EditorView): HTMLElement {
		const box = document.createElement("input");
		box.type = "checkbox";
		box.className = LIVE.checkbox;
		box.checked = this.checked;
		box.tabIndex = -1;
		box.addEventListener("mousedown", (event) => {
			if (event.button !== 0) return;
			// The press is the box's: the selection stays, so the line isn't revealed.
			event.preventDefault();
			toggleAt(view, view.posAtDOM(box));
		});
		// The box changes when the text does, not by itself.
		box.addEventListener("click", (event) => event.preventDefault());
		return box;
	}
	override ignoreEvent(): boolean {
		return true;
	}
}

/** The task marker at `at` (`[ ]`, `[x]`) ticked or cleared: one change, undone as one. */
export function toggleAt(view: EditorView, at: number): boolean {
	const { state } = view;
	if (state.readOnly) return false;
	const marker = state.sliceDoc(at, at + 3);
	if (!/^\[[ xX]\]$/.test(marker)) return false;
	view.dispatch({ changes: { from: at + 1, to: at + 2, insert: marker[1] === " " ? "x" : " " }, userEvent: "input" });
	return true;
}

/** A horizontal rule. */
class Rule extends WidgetType {
	override eq(): boolean {
		return true;
	}
	override toDOM(): HTMLElement {
		const span = document.createElement("span");
		span.className = LIVE.rule;
		span.setAttribute("role", "separator");
		return span;
	}
}

const HIDE = Decoration.replace({});

/** The decorations and the atomic ranges of `view`'s visible lines. */
function drawnIn(view: EditorView): { decorations: DecorationSet; atomic: RangeSet<Decoration> } {
	const { state } = view;
	const selected = selectedLines(state);
	const found: Range<Decoration>[] = [];
	const atomic: Range<Decoration>[] = [];
	const lineAttributes = new Map<number, { classes: string[]; callout?: string }>();
	const away = (at: number) => !selected.has(state.doc.lineAt(at).number);
	for (const { from, to } of view.visibleRanges) {
		const drawn = inlineRanges(state, from, to, selected);
		for (const { from: a, to: b } of drawn.hide) {
			found.push(HIDE.range(a, b));
			if (away(a)) atomic.push(HIDE.range(a, b));
		}
		for (const mark of drawn.marks)
			found.push(
				Decoration.mark({
					class: mark.className,
					...(mark.link !== undefined && { attributes: { "data-link": mark.link } }),
				}).range(mark.from, mark.to),
			);
		for (const widget of drawn.widgets) {
			const shape =
				widget.kind === "bullet"
					? new Bullet(widget.depth)
					: widget.kind === "checkbox"
						? new Checkbox(widget.checked)
						: new Rule();
			const decoration = Decoration.replace({ widget: shape });
			found.push(decoration.range(widget.from, widget.to));
			if (away(widget.from)) atomic.push(decoration.range(widget.from, widget.to));
		}
		for (const { at, className, callout } of drawn.lineClasses) {
			const was = lineAttributes.get(at) ?? { classes: [] };
			was.classes.push(className);
			if (callout !== undefined) was.callout = callout;
			lineAttributes.set(at, was);
		}
	}
	for (const [at, { classes, callout }] of lineAttributes)
		found.push(
			Decoration.line({
				class: classes.join(" "),
				...(callout !== undefined && { attributes: { "data-callout": callout } }),
			}).range(at),
		);
	return { decorations: Decoration.set(found, true), atomic: Decoration.set(atomic, true) };
}

const DRAWN = ViewPlugin.fromClass(
	class {
		decorations: DecorationSet;
		atomic: RangeSet<Decoration>;
		constructor(view: EditorView) {
			({ decorations: this.decorations, atomic: this.atomic } = drawnIn(view));
		}
		update(update: ViewUpdate) {
			if (
				update.docChanged ||
				update.selectionSet ||
				update.viewportChanged ||
				syntaxTree(update.state) !== syntaxTree(update.startState)
			)
				({ decorations: this.decorations, atomic: this.atomic } = drawnIn(update.view));
		}
	},
	{
		decorations: (plugin) => plugin.decorations,
		provide: (plugin) =>
			EditorView.atomicRanges.of((view) => view.plugin(plugin)?.atomic ?? (RangeSet.empty as RangeSet<Decoration>)),
	},
);

/**
 * A press on a link follows it (`LIVE_HOST.follow`); on a line the selection is on, where the link shows as written,
 * only a Mod-press does, so a press there puts the cursor in it.
 */
const FOLLOW = EditorView.domEventHandlers({
	mousedown: (event, view) => {
		if (event.button !== 0 || !(event.target instanceof Element)) return false;
		const link = event.target.closest<HTMLElement>(`.${LIVE.link}[data-link]`);
		const target = link?.dataset.link;
		if (link == null || target === undefined) return false;
		const mod = event.metaKey || event.ctrlKey;
		const at = view.posAtDOM(link);
		if (!mod && selectedLines(view.state).has(view.state.doc.lineAt(at).number)) return false;
		event.preventDefault();
		view.state.facet(LIVE_HOST).follow(target);
		return true;
	},
});

/** Live's inline drawing (see the file's head). */
export const liveInline: Extension = [DRAWN, FOLLOW];
