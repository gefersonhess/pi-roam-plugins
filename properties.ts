// A note's frontmatter read as properties, as Obsidian's properties header shows them: where the block is in the text,
// its keys with their values (a list's items each a chip), and a tone for the values of a task's status and priority.
import { isMap, isScalar, isSeq, parseDocument, stringify } from "yaml";

/** The frontmatter block: from the start of its first `---` line to the end of its closing line, and its YAML. */
export type Frontmatter = {
	readonly from: number;
	readonly to: number;
	/** Where the text after it begins: the line after the closing line, or the end of the text. */
	readonly body: number;
	readonly yaml: string;
	/** Where the YAML begins in the text: the line after the first `---`. */
	readonly start: number;
};

/** A property's value as shown: words, a list's items, or nothing. */
export type Value =
	| { readonly kind: "text"; readonly text: string }
	| { readonly kind: "list"; readonly items: readonly string[] }
	| { readonly kind: "empty" };

/** A property: its key, its value, and where its key's line begins in the note's text. */
export type Property = { readonly key: string; readonly value: Value; readonly at: number };

/** How a chip looks: a task's status or priority in a colour, any other value plain. */
export type Tone = "plain" | "positive" | "negative" | "warning" | "information" | "quiet";

const OPENING = /^---[ \t]*$/;
const CLOSING = /^(?:---|\.\.\.)[ \t]*$/;

/** The frontmatter at the start of `text`: a `---` first line, up to the next `---` or `...` line. */
export function frontmatterOf(text: string): Frontmatter | undefined {
	const first = text.indexOf("\n");
	if (first === -1 || !OPENING.test(text.slice(0, first))) return undefined;
	const start = first + 1;
	for (let at = start; at <= text.length; ) {
		const end = text.indexOf("\n", at);
		const lineEnd = end === -1 ? text.length : end;
		if (CLOSING.test(text.slice(at, lineEnd)))
			return { from: 0, to: lineEnd, body: end === -1 ? text.length : end + 1, yaml: text.slice(start, at), start };
		if (end === -1) break;
		at = end + 1;
	}
	return undefined;
}

/**
 * The properties of `frontmatter`, in the order written; `undefined` where its YAML doesn't parse or isn't a map of
 * keys, so the YAML shows as it is.
 */
export function propertiesOf(frontmatter: Frontmatter): readonly Property[] | undefined {
	const document = parseDocument(frontmatter.yaml, { prettyErrors: false });
	if (document.errors.length > 0) return undefined;
	const contents = document.contents;
	if (contents === null) return [];
	if (!isMap(contents)) return undefined;
	const properties: Property[] = [];
	for (const pair of contents.items) {
		const key = isScalar(pair.key) ? pair.key : undefined;
		if (key === undefined || key.value === null || typeof key.value === "object") return undefined;
		const offset = key.range?.[0] ?? 0;
		const lineStart = frontmatter.yaml.lastIndexOf("\n", offset - 1) + 1;
		properties.push({
			key: String(key.value),
			value: shownValue(pair.value),
			at: frontmatter.start + lineStart,
		});
	}
	return properties;
}

/** A YAML node as shown: a list's items as words each, a scalar as its words, a map in YAML's flow style. */
function shownValue(node: unknown): Value {
	if (node === null || node === undefined) return { kind: "empty" };
	if (isSeq(node))
		return { kind: "list", items: node.items.map((item) => wordsOf(item)).filter((each) => each !== "") };
	const words = wordsOf(node);
	return words === "" ? { kind: "empty" } : { kind: "text", text: words };
}

function wordsOf(node: unknown): string {
	if (node === null || node === undefined) return "";
	if (isScalar(node)) return node.value === null || node.value === undefined ? "" : String(node.value);
	const js = (node as { toJSON?: () => unknown }).toJSON?.() ?? node;
	return stringify(js, { collectionStyle: "flow" }).trim();
}

/** The values of a task's status and priority (TaskNotes' own) that have a colour; any other value is plain. */
const TONES: Readonly<Record<string, Readonly<Record<string, Tone>>>> = {
	status: {
		open: "plain",
		"in-progress": "information",
		waiting: "warning",
		blocked: "negative",
		done: "positive",
		cancelled: "quiet",
	},
	priority: { high: "negative", medium: "warning", low: "information", none: "quiet" },
};

/** Whether `key`'s value shows as a chip, even when it is one word: a task's status and priority do. */
export function isChip(key: string): boolean {
	return Object.hasOwn(TONES, key.toLowerCase());
}

/** The tone of the chip for `value` of `key`. */
export function toneOf(key: string, value: string): Tone {
	return TONES[key.toLowerCase()]?.[value.toLowerCase()] ?? "plain";
}
