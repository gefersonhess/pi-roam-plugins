// The frontmatter in the editor: drawn as a table of properties while the cursor is elsewhere, as its YAML lines while
// the cursor or the selection is in it. Only how it is drawn changes, never the text. Folds don't start in it.
import { foldEffect } from "@codemirror/language";
import { EditorState, type Extension, Facet, type Range, StateField, Transaction } from "@codemirror/state";
import { Decoration, type DecorationSet, EditorView, WidgetType } from "@codemirror/view";
import { type Frontmatter, frontmatterOf, isChip, type Property, propertiesOf, toneOf } from "./properties.ts";
import { type Editing, editingsOf } from "./property-edits.ts";
import { ENGLISH, FIELD, type FieldContext, type FieldWords, fieldFor } from "./property-fields.ts";

/** The words of the table's fields: the editor gives its own messages. */
export const PROPERTY_WORDS = Facet.define<FieldWords, FieldWords>({
	combine: (given) => given[0] ?? ENGLISH,
});

/** How far into the text a frontmatter is looked for: a longer one shows as its YAML. */
const LOOKS_AT = 65536;

/** The frontmatter of `state`'s text, if it has one. */
export function frontmatterIn(state: EditorState): Frontmatter | undefined {
	const { doc } = state;
	if (doc.lines < 2 || !/^---[ \t]*$/.test(doc.line(1).text)) return undefined;
	return frontmatterOf(doc.sliceString(0, Math.min(doc.length, LOOKS_AT)));
}

/** The properties of the last YAML read: the same YAML isn't parsed again on each key press below it. */
let last: { readonly yaml: string; readonly start: number; readonly properties: readonly Property[] | undefined } = {
	yaml: "",
	start: 0,
	properties: undefined,
};

function propertiesIn(frontmatter: Frontmatter): readonly Property[] | undefined {
	if (last.yaml !== frontmatter.yaml || last.start !== frontmatter.start)
		last = { yaml: frontmatter.yaml, start: frontmatter.start, properties: propertiesOf(frontmatter) };
	return last.properties;
}

/** Whether a range of `state`'s selection touches `from` to `to`. */
function isSelectedIn(state: EditorState, from: number, to: number): boolean {
	return state.selection.ranges.some((range) => range.from <= to && range.to >= from);
}

/** What the table needs to edit values in place: how each is edited, and how to make an edit. */
export type Editable = FieldContext & { readonly editings: ReadonlyMap<string, Editing> };

/**
 * The table of `properties`, its keys pressed to edit their lines as YAML (`onPress` with the line's start); with
 * `editable`, values that can be are edited in place.
 */
export function propertiesTable(
	properties: readonly Property[],
	onPress?: (at: number) => void,
	editable?: Editable,
): HTMLElement {
	const table = document.createElement("div");
	table.className = "md-properties";
	for (const { key, value, at } of properties) {
		const row = document.createElement("div");
		row.className = "md-property";
		row.dataset.at = String(at);
		const name = document.createElement("span");
		name.className = "md-property-key";
		name.textContent = key;
		name.title = editable === undefined ? key : `${key}: ${editable.words.editYaml}`;
		const shown = document.createElement("span");
		shown.className = "md-property-value";
		const editing = editable?.editings.get(key);
		const field = editing === undefined || editable === undefined ? undefined : fieldFor(key, editing, editable);
		const chip = (words: string) => {
			const each = document.createElement("span");
			each.className = "md-chip";
			each.dataset.tone = toneOf(key, words);
			each.textContent = words;
			return each;
		};
		if (field !== undefined) {
			row.dataset.editable = "";
			shown.append(field);
		} else if (value.kind === "list") shown.append(...value.items.map(chip));
		else if (value.kind === "text" && isChip(key)) shown.append(chip(value.text));
		else if (value.kind === "text") shown.textContent = value.text;
		row.append(name, shown);
		table.append(row);
	}
	if (onPress !== undefined)
		table.addEventListener("mousedown", (event) => {
			if (event.button !== 0) return;
			const target = event.target instanceof Element ? event.target : null;
			// The fields take their own presses.
			if (target?.closest(`[${FIELD}]`)) return;
			event.preventDefault();
			const row = target?.closest<HTMLElement>(".md-property");
			// Beside an edited value, a press does nothing: its key opens the YAML.
			if (row?.dataset.editable !== undefined && target?.closest(".md-property-key") === null) return;
			onPress(Number(row?.dataset.at ?? properties[0]?.at ?? 0));
		});
	return table;
}

/** The key of the list whose field takes the focus when the table is next drawn: after Enter adds an item. */
let refocus: string | undefined;

class PropertiesWidget extends WidgetType {
	readonly frontmatter: Frontmatter;
	readonly properties: readonly Property[];
	readonly readOnly: boolean;
	constructor(frontmatter: Frontmatter, properties: readonly Property[], readOnly: boolean) {
		super();
		this.frontmatter = frontmatter;
		this.properties = properties;
		this.readOnly = readOnly;
	}
	override eq(other: PropertiesWidget): boolean {
		return (
			other.frontmatter.yaml === this.frontmatter.yaml &&
			other.frontmatter.start === this.frontmatter.start &&
			other.readOnly === this.readOnly
		);
	}
	override toDOM(view: EditorView): HTMLElement {
		// A press on a key puts the cursor at the start of its line: the YAML then shows, to be edited as text.
		const table = propertiesTable(
			this.properties,
			(at) => {
				view.focus();
				view.dispatch({ selection: { anchor: Math.min(at, view.state.doc.length) }, scrollIntoView: true });
			},
			this.readOnly ? undefined : editableIn(view, this.frontmatter),
		);
		const wanted = refocus;
		refocus = undefined;
		if (wanted !== undefined)
			queueMicrotask(() =>
				table.querySelector<HTMLElement>(`[data-adds="${CSS.escape(wanted)}"]`)?.focus({ preventScroll: true }),
			);
		return table;
	}
	/** Presses and keys in the table are its own: CodeMirror and Vim leave them to the fields. */
	override ignoreEvent(): boolean {
		return true;
	}
	override get estimatedHeight(): number {
		return this.properties.length * 26 + 12;
	}
}

/** How the table edits `frontmatter`'s values in `view`: each edit made on the YAML as it is then, one undo step. */
function editableIn(view: EditorView, frontmatter: Frontmatter): Editable {
	return {
		editings: editingsOf(frontmatter.yaml),
		words: view.state.facet(PROPERTY_WORDS),
		edit: (edit, list) => {
			const now = frontmatterIn(view.state);
			if (now === undefined || view.state.readOnly) return;
			const change = edit(now.yaml);
			if (change === undefined) return;
			refocus = list;
			view.dispatch({
				changes: { from: now.start + change.from, to: now.start + change.to, insert: change.insert },
				userEvent: "input.property",
			});
			refocus = undefined;
		},
	};
}

/** How `state` draws its frontmatter: the table, or its YAML lines marked to look quiet. */
function drawnIn(state: EditorState): DecorationSet {
	const frontmatter = frontmatterIn(state);
	if (frontmatter === undefined) return Decoration.none;
	const properties = propertiesIn(frontmatter);
	if (properties !== undefined && properties.length > 0 && !isSelectedIn(state, frontmatter.from, frontmatter.to))
		return Decoration.set(
			Decoration.replace({
				widget: new PropertiesWidget(frontmatter, properties, state.readOnly),
				block: true,
			}).range(frontmatter.from, frontmatter.to),
		);
	const lines: Range<Decoration>[] = [];
	const last = state.doc.lineAt(frontmatter.to).number;
	for (let at = 1; at <= last; at++) lines.push(RAW.range(state.doc.line(at).from));
	return Decoration.set(lines);
}

const RAW = Decoration.line({ class: "md-frontmatter" });

/** The frontmatter's drawing: block decorations must come from a state field. */
const DRAWN = StateField.define<DecorationSet>({
	create: drawnIn,
	update: (drawn, transaction) =>
		transaction.docChanged || transaction.selection || transaction.startState.readOnly !== transaction.state.readOnly
			? drawnIn(transaction.state)
			: drawn,
	provide: (field) => EditorView.decorations.from(field),
});

/**
 * Folds that would start in the frontmatter left out: Markdown reads its lines as a heading, and a fold there would
 * hide part of the table and the text below it (`zM`, fold all).
 */
const NO_FOLDS_IN = EditorState.transactionFilter.of((transaction) => {
	if (transaction.docChanged) return transaction;
	const folds = transaction.effects.filter((effect) => effect.is(foldEffect));
	if (folds.length === 0) return transaction;
	const frontmatter = frontmatterIn(transaction.startState);
	if (frontmatter === undefined) return transaction;
	const kept = transaction.effects.filter((effect) => !effect.is(foldEffect) || effect.value.from > frontmatter.to);
	if (kept.length === transaction.effects.length) return transaction;
	const userEvent = transaction.annotation(Transaction.userEvent);
	return {
		effects: kept,
		scrollIntoView: transaction.scrollIntoView,
		...(transaction.selection !== undefined && { selection: transaction.selection }),
		...(userEvent !== undefined && { annotations: Transaction.userEvent.of(userEvent) }),
	};
});

const LOOKS = EditorView.theme({
	".md-properties": {
		display: "grid",
		gridTemplateColumns: "minmax(6rem, max-content) minmax(0, 1fr)",
		columnGap: "16px",
		margin: "0 2px 8px",
		padding: "6px 0",
		borderBlockEnd: "1px solid var(--semantic-color-border-edge)",
		fontFamily: "var(--semantic-font-family-ui)",
		fontSize: "0.85em",
		lineHeight: "1.5",
		cursor: "text",
	},
	".md-property": { display: "contents" },
	".md-property > *": { padding: "2px 0", borderRadius: "4px" },
	".md-property:hover > *": { backgroundColor: "var(--semantic-color-background-fill-secondary)" },
	".md-property-key": {
		color: "var(--semantic-color-text-secondary)",
		overflow: "hidden",
		textOverflow: "ellipsis",
		whiteSpace: "nowrap",
		maxWidth: "12rem",
		paddingInlineStart: "4px",
	},
	".md-property-value": {
		color: "var(--semantic-color-text-primary)",
		display: "flex",
		flexWrap: "wrap",
		gap: "4px",
		alignItems: "center",
		overflowWrap: "anywhere",
		minHeight: "1.5em",
	},
	".md-chip": {
		padding: "0 8px",
		borderRadius: "999px",
		backgroundColor: "var(--semantic-color-background-fill-secondary)",
		color: "var(--semantic-color-text-primary)",
		whiteSpace: "nowrap",
	},
	'.md-chip[data-tone="positive"]': {
		backgroundColor: "var(--semantic-color-background-fill-secondary-positive)",
		color: "var(--semantic-color-text-on-secondary-fill-positive)",
	},
	'.md-chip[data-tone="negative"]': {
		backgroundColor: "var(--semantic-color-background-fill-secondary-negative)",
		color: "var(--semantic-color-text-on-secondary-fill-negative)",
	},
	'.md-chip[data-tone="warning"]': {
		backgroundColor: "var(--semantic-color-background-fill-secondary-warning)",
		color: "var(--semantic-color-text-on-secondary-fill-warning)",
	},
	'.md-chip[data-tone="information"]': {
		backgroundColor: "var(--semantic-color-background-fill-secondary-information)",
		color: "var(--semantic-color-text-on-secondary-fill-information)",
	},
	'.md-chip[data-tone="quiet"]': { color: "var(--semantic-color-text-secondary)" },
	// The fields that edit a value in place look like the value until they are used.
	".md-property[data-editable] > .md-property-key": { cursor: "pointer" },
	".md-property[data-editable] > .md-property-key:hover": { color: "var(--semantic-color-text-link)" },
	".md-field": {
		font: "inherit",
		color: "inherit",
		background: "transparent",
		border: "1px solid transparent",
		borderRadius: "4px",
		padding: "0 4px",
		margin: "0 0 0 -5px",
		minWidth: "0",
		outline: "none",
	},
	".md-field:hover": { borderColor: "var(--semantic-color-border-edge)" },
	".md-field:focus": {
		borderColor: "var(--semantic-color-text-link)",
		backgroundColor: "var(--semantic-color-background-canvas)",
	},
	".md-field-text": { flex: "1 1 auto", width: "100%" },
	".md-field-date": { colorScheme: "light dark" },
	".md-field-check": { margin: "0", accentColor: "var(--semantic-color-text-link)", cursor: "pointer" },
	".md-field-choice": {
		font: "inherit",
		border: "none",
		appearance: "none",
		cursor: "pointer",
		outline: "none",
	},
	".md-field-choice:focus-visible": { boxShadow: "0 0 0 1px var(--semantic-color-text-link)" },
	".md-field-list": { display: "flex", flexWrap: "wrap", gap: "4px", alignItems: "center", flex: "1 1 auto" },
	".md-field-list > .md-chip": { display: "inline-flex", alignItems: "center", gap: "2px", paddingInlineEnd: "2px" },
	".md-chip-remove": {
		font: "inherit",
		color: "var(--semantic-color-text-secondary)",
		background: "none",
		border: "none",
		borderRadius: "999px",
		padding: "0 4px",
		lineHeight: "1",
		cursor: "pointer",
	},
	".md-chip-remove:hover": {
		color: "var(--semantic-color-text-primary)",
		backgroundColor: "var(--semantic-color-background-fill-ghost-neutral-hover)",
	},
	".md-field-add": { flex: "1 1 4rem", width: "4rem", margin: "0" },
	".md-field-add::placeholder": { color: "var(--semantic-color-text-secondary)", opacity: "0.6" },
	// Markdown reads the YAML's lines as a heading: as YAML they look plain.
	".cm-line.md-frontmatter, .cm-line.md-frontmatter *": {
		color: "var(--semantic-color-text-secondary)",
		fontSize: "inherit",
		fontWeight: "normal",
	},
});

/** The frontmatter drawn as properties. */
export const PROPERTIES: Extension = [DRAWN, NO_FOLDS_IN, LOOKS];
