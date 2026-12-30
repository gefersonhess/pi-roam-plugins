// Edits to one property of a frontmatter's YAML, as the properties table makes them: each changes only that property's
// value (or one item of its list) and leaves every other byte as written: comments, order, quotes, list styles.
import { isMap, isScalar, isSeq, type Pair, parseDocument, type Scalar, type YAMLSeq } from "yaml";

/** A change to the YAML: the text from `from` to `to` replaced with `insert`. */
export type Change = { readonly from: number; readonly to: number; readonly insert: string };

/** How a property's value is edited in the table, or `none` where it is edited as YAML only. */
export type Editing =
	| { readonly kind: "text"; readonly text: string }
	| { readonly kind: "choice"; readonly value: string; readonly choices: readonly string[] }
	| { readonly kind: "check"; readonly checked: boolean }
	| { readonly kind: "date"; readonly date: string }
	| { readonly kind: "list"; readonly items: readonly string[] }
	| { readonly kind: "none" };

/** The values a task's status and priority are chosen from (TaskNotes' own). */
const CHOICES: Readonly<Record<string, readonly string[]>> = {
	status: ["open", "in-progress", "waiting", "blocked", "done", "cancelled"],
	priority: ["high", "medium", "low", "none"],
};

/** Keys whose value is a list even while it is empty: an item added to them starts a list. */
const LISTS = new Set(["tags", "aliases", "cssclasses"]);

const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** `change` made to `yaml`. */
export function applied(yaml: string, change: Change): string {
	return yaml.slice(0, change.from) + change.insert + yaml.slice(change.to);
}

/** How each property of `yaml` is edited, by key; empty where the YAML doesn't parse or isn't a map. */
export function editingsOf(yaml: string): ReadonlyMap<string, Editing> {
	const pairs = pairsOf(yaml);
	const editings = new Map<string, Editing>();
	for (const [key, pair] of pairs ?? []) editings.set(key, editingOf(yaml, key, pair));
	return editings;
}

/** `key`'s value set to `text`, quoted where it must be; `undefined` where `key` isn't there or isn't one value. */
export function setValue(yaml: string, key: string, text: string): Change | undefined {
	const pair = pairsOf(yaml)?.get(key);
	if (pair === undefined) return undefined;
	const node = pair.value;
	if (!isScalar(node) || !isEditable(yaml, node)) return undefined;
	const [from, to] = rangeOf(node);
	const empty = isEmpty(node);
	if (text === "") {
		// Nothing left after the colon: the spaces before the value go with it.
		let start = from;
		while (start > 0 && (yaml[start - 1] === " " || yaml[start - 1] === "\t")) start--;
		return empty ? undefined : { from: start, to, insert: "" };
	}
	const written = scalarText(text, "value", empty ? undefined : node);
	if (from === to) {
		const spaced = from > 0 && (yaml[from - 1] === " " || yaml[from - 1] === "\t");
		return { from, to, insert: spaced ? written : ` ${written}` };
	}
	return { from, to, insert: written };
}

/** `item` added at the end of `key`'s list, in the list's style; `undefined` where `key` isn't a list. */
export function addListItem(yaml: string, key: string, item: string): Change | undefined {
	if (item === "") return undefined;
	const pair = pairsOf(yaml)?.get(key);
	if (pair === undefined) return undefined;
	const node = pair.value;
	if ((node === null || isScalar(node)) && LISTS.has(key.toLowerCase()) && (node === null || isEmpty(node))) {
		// An empty list key: the item starts a block list on the line below.
		const after = node === null ? (pair.key as Scalar).range?.[1] : rangeOf(node)[0];
		if (after === undefined) return undefined;
		const end = lineEnd(yaml, after);
		const trailing = yaml.slice(after, end);
		if (trailing.trim() !== "" && !trailing.trim().startsWith("#")) return undefined;
		return { from: end, to: end, insert: `\n  - ${scalarText(item, "block")}` };
	}
	if (!isSeq(node) || itemsOf(yaml, node) === undefined) return undefined;
	const items = node.items as Scalar[];
	if (node.flow === true) {
		const last = items.at(-1);
		if (last !== undefined) {
			const at = rangeOf(last)[1];
			return { from: at, to: at, insert: `, ${scalarText(item, "flow")}` };
		}
		const open = node.range?.[0];
		if (open === undefined || yaml[open] !== "[") return undefined;
		return { from: open + 1, to: open + 1, insert: scalarText(item, "flow") };
	}
	const last = items.at(-1);
	if (last === undefined) return undefined;
	const [start, end] = rangeOf(last);
	const prefix = yaml.slice(lineStart(yaml, start), start);
	const at = lineEnd(yaml, end);
	return { from: at, to: at, insert: `\n${prefix}${scalarText(item, "block")}` };
}

/** The item at `index` of `key`'s list taken out, with its line or its comma; `undefined` where there's no such item. */
export function removeListItem(yaml: string, key: string, index: number): Change | undefined {
	const node = pairsOf(yaml)?.get(key)?.value;
	if (!isSeq(node) || itemsOf(yaml, node) === undefined) return undefined;
	const items = node.items as Scalar[];
	const item = items[index];
	if (item === undefined) return undefined;
	const [from, to] = rangeOf(item);
	if (node.flow === true) {
		const next = items[index + 1];
		if (next !== undefined) return { from, to: rangeOf(next)[0], insert: "" };
		const previous = items[index - 1];
		return { from: previous === undefined ? from : rangeOf(previous)[1], to, insert: "" };
	}
	const start = lineStart(yaml, from);
	const end = lineEnd(yaml, to);
	return end < yaml.length
		? { from: start, to: end + 1, insert: "" }
		: { from: Math.max(0, start - 1), to: end, insert: "" };
}

/** The top-level pairs of `yaml` by key; `undefined` where it doesn't parse or isn't a map of plain keys. */
function pairsOf(yaml: string): ReadonlyMap<string, Pair> | undefined {
	const document = parseDocument(yaml, { prettyErrors: false });
	if (document.errors.length > 0) return undefined;
	const contents = document.contents;
	if (contents === null) return new Map();
	if (!isMap(contents)) return undefined;
	const pairs = new Map<string, Pair>();
	for (const pair of contents.items) {
		const key = isScalar(pair.key) ? pair.key.value : undefined;
		if (key === undefined || key === null || typeof key === "object") return undefined;
		pairs.set(String(key), pair as Pair);
	}
	return pairs;
}

function editingOf(yaml: string, key: string, pair: Pair): Editing {
	const node = pair.value;
	const choices = CHOICES[key.toLowerCase()];
	if (node === null || (isScalar(node) && isEmpty(node))) {
		if (LISTS.has(key.toLowerCase())) return { kind: "list", items: [] };
		return choices === undefined ? { kind: "text", text: "" } : { kind: "choice", value: "", choices };
	}
	if (isSeq(node)) {
		const items = itemsOf(yaml, node);
		return items === undefined ? { kind: "none" } : { kind: "list", items };
	}
	if (!isScalar(node) || !isEditable(yaml, node)) return { kind: "none" };
	const value = node.value;
	if (typeof value === "boolean") return { kind: "check", checked: value };
	const text = node.type === "PLAIN" ? String(node.source ?? value) : String(value);
	if (choices !== undefined)
		return { kind: "choice", value: text, choices: choices.includes(text) ? choices : [...choices, text] };
	if (typeof value === "string" && DATE.test(value)) return { kind: "date", date: value };
	return { kind: "text", text };
}

/** The items of a list of one-line scalars, as words; `undefined` where any item is something else. */
function itemsOf(yaml: string, node: YAMLSeq): readonly string[] | undefined {
	const items: string[] = [];
	for (const item of node.items) {
		if (!isScalar(item) || !isEditable(yaml, item) || isEmpty(item)) return undefined;
		items.push(String(item.value));
	}
	return items;
}

/** Whether `node` is a value written on one line, plain or quoted, without a tag or an anchor. */
function isEditable(yaml: string, node: Scalar): boolean {
	if (node.tag !== undefined || node.anchor !== undefined || node.range === undefined || node.range === null)
		return false;
	if (node.type !== "PLAIN" && node.type !== "QUOTE_DOUBLE" && node.type !== "QUOTE_SINGLE") return false;
	const [from, to] = rangeOf(node);
	return !yaml.slice(from, to).includes("\n");
}

/** Whether `node` has nothing written: `key:` alone, or `~`/`null`. */
function isEmpty(node: Scalar): boolean {
	return node.value === null;
}

function rangeOf(node: Scalar): readonly [number, number] {
	const range = node.range ?? [0, 0, 0];
	return [range[0], range[1]];
}

function lineStart(text: string, at: number): number {
	return text.lastIndexOf("\n", at - 1) + 1;
}

function lineEnd(text: string, at: number): number {
	const end = text.indexOf("\n", at);
	return end === -1 ? text.length : end;
}

/** Where a value is written: after `key:`, as an item of `[a, b]`, or as an item `- a`. */
type Place = "value" | "flow" | "block";

const PLACED: Readonly<Record<Place, (text: string) => string>> = {
	value: (text) => `k: ${text}\n`,
	flow: (text) => `k: [${text}]\n`,
	block: (text) => `k:\n  - ${text}\n`,
};

/**
 * `text` as YAML at `place`: in the quotes `was` had, plain where it reads back as the same words (and, where `was`
 * was a string, as a string), else in double quotes.
 */
export function scalarText(text: string, place: Place, was?: Scalar): string {
	if (was?.type === "QUOTE_SINGLE") return `'${text.replaceAll("'", "''")}'`;
	if (was?.type === "QUOTE_DOUBLE") return JSON.stringify(text);
	const wasString = was === undefined || typeof was.value === "string";
	return readsPlain(text, place, wasString) ? text : JSON.stringify(text);
}

function readsPlain(text: string, place: Place, asString: boolean): boolean {
	if (text.includes("\n")) return false;
	const document = parseDocument(PLACED[place](text), { prettyErrors: false });
	if (document.errors.length > 0 || !isMap(document.contents)) return false;
	const pair = document.contents.items[0];
	let node: unknown = pair?.value;
	if (place !== "value") {
		if (!isSeq(node) || node.items.length !== 1) return false;
		node = node.items[0];
	}
	if (!isScalar(node) || node.type !== "PLAIN" || node.source !== text || node.comment) return false;
	return asString ? node.value === text : true;
}
