// The prose checks, as Word-Smith's (https://github.com/Sadsnake1/word-smith): filler words, the passive voice, a word
// said twice and clichés, found in a line of text by regular expressions made once. Guesswork, a nudge to read again,
// not a verdict. Inline code, links' addresses, URLs and HTML tags are left out; code blocks and the frontmatter are
// the view's to skip (`prose-view.ts`).
import { CLICHES, FILLER } from "./prose-words.ts";

/** What a finding is. */
export type ProseKind = "filler" | "passive" | "doubled" | "cliche";

/** A finding in a line: its kind, from and to as offsets in the line's text. */
export type Finding = { readonly from: number; readonly to: number; readonly kind: ProseKind };

/** What stands for a left-out part of a line: neither a word nor a space, so no rule matches over it. */
const HIDDEN = "\u0001";

/** What the checks don't read in a line: inline code, links' addresses, wiki links, URLs, emails, HTML tags. */
const LEFT_OUT = [
	/(`+)[^`]*?\1/g,
	/\]\([^)]*\)/g,
	/\[\[[^\]]*\]\]/g,
	/\b(?:https?|ftp|file|mailto):\S+/gi,
	/\bwww\.\S+/gi,
	/[\w.+-]+@[\w-]+\.[\w.-]+/g,
	/<\/?[A-Za-z][^>]*>/g,
];

/** `line` with its left-out parts hidden, of the same length. */
export function readable(line: string): string {
	let text = line;
	for (const each of LEFT_OUT) text = text.replace(each, (found) => HIDDEN.repeat(found.length));
	return text;
}

/** A word's letters: an apostrophe and a hyphen inside a word keep it one. */
const WORD = "[A-Za-z0-9'’]";

/** Between the words of a phrase: spaces, and a comma (*easy come, easy go*). */
const BETWEEN = "[ \\t]*,?[ \\t]+";

/** A pattern of Word-Smith's lists as a regular expression's source (see `prose-words.ts`). */
export function phraseSource(pattern: string): string {
	const words = (text: string) =>
		text
			.split(" ")
			.map((word) => word.replace(/[.*+?^${}()|[\]-]/g, "\\$&").replace(/['’]/g, "['’]"))
			.join(BETWEEN);
	let source = "";
	let at = 0;
	for (const choice of pattern.matchAll(/\{([^}]*)\}/g)) {
		source += words(pattern.slice(at, choice.index));
		const inside = choice[1] ?? "";
		source +=
			inside === "*"
				? `${WORD}+(?:${BETWEEN}${WORD}+){0,3}?`
				: `(?:${inside
						.split("|")
						.map((each) => words(each))
						.join("|")})`;
		at = choice.index + choice[0].length;
	}
	return source + words(pattern.slice(at));
}

/** A regular expression for any of `entries`' patterns as whole words, the longest first. */
function anyOf(entries: readonly string[]): RegExp {
	const patterns = entries
		.flatMap((line) => line.split(","))
		.map((each) => each.trim())
		.filter((each) => each !== "")
		.sort((a, b) => b.length - a.length);
	return new RegExp(`(?<!${WORD})(?:${patterns.map(phraseSource).join("|")})(?!${WORD})`, "gi");
}

/** Past participles that don't end in -ed, for the passive. */
const PARTICIPLES =
	"arisen awoken beaten bent bitten blown born borne bought bound broken brought built burnt caught chosen cut dealt " +
	"done drawn driven drunk eaten fallen fed felt fought found forbidden forgiven forgotten frozen given ground grown " +
	"held hidden hit hung hurt kept known laid led left lent let lit lost made meant met mistaken overcome paid put " +
	"quit read rid ridden risen rung said seen sent set sewn shaken shaped shed shot shown shut slain sold sought sown " +
	"spent split spoken spread spun stolen struck stuck stung sung sunk sworn swept taken taught thought thrown told " +
	"torn understood undone upset withdrawn woken won worn woven wound written";

/** Words in -ed that aren't participles. */
const NOT_PARTICIPLES =
	"bed bred breed embed exceed feed heed hundred indeed kindred need proceed red seed shed shred sled sped speed " +
	"succeed sacred naked wicked rugged ragged jagged crooked";

/** A form of *be* or *get*, maybe an adverb, then a past participle: *was built*, *is often said*, *got caught*. */
const PASSIVE = new RegExp(
	`(?<!${WORD})(?:am|is|are|was|were|be|been|being|get|gets|got|gotten|getting|isn['’]t|aren['’]t|wasn['’]t|` +
		`weren['’]t)(?:[ \\t]+(?:not|never|always|often|also|just|[A-Za-z]+ly))?[ \\t]+` +
		`(?:(?!(?:${NOT_PARTICIPLES.split(" ").join("|")})(?!${WORD}))[A-Za-z]+ed|${PARTICIPLES.split(" ").join("|")})` +
		`(?!${WORD})`,
	"gi",
);

/** Words written twice that are often meant: *had had*, *that that*. */
const MEANT_TWICE = new Set(["had", "that", "ha", "haha", "bye", "ho", "la", "na", "no", "so", "tut", "knock", "chop"]);

/** A word, then the same word again. */
const DOUBLED = new RegExp(`(?<!${WORD})(${WORD}+)[ \\t]+\\1(?!${WORD})`, "gi");

/** The phrase rules, made the first time a line is read. */
let phrases: { readonly cliche: RegExp; readonly filler: RegExp } | undefined;

/** What each rule finds in `text`. */
function found(rule: RegExp, kind: ProseKind, text: string, keep?: (match: RegExpExecArray) => boolean): Finding[] {
	const all: Finding[] = [];
	rule.lastIndex = 0;
	for (let match = rule.exec(text); match !== null; match = rule.exec(text)) {
		if (match[0] === "") {
			rule.lastIndex++;
			continue;
		}
		if (keep === undefined || keep(match)) all.push({ from: match.index, to: match.index + match[0].length, kind });
	}
	return all;
}

/** The findings in a line of text, in order. Where two overlap, a cliché wins, then a doubled word, the passive, a filler. */
export function findingsIn(line: string): Finding[] {
	if (!/[A-Za-z]/.test(line)) return [];
	phrases ??= { cliche: anyOf(CLICHES), filler: anyOf(FILLER) };
	const text = readable(line);
	const kept: Finding[] = [];
	const candidates = [
		...found(phrases.cliche, "cliche", text),
		...found(
			DOUBLED,
			"doubled",
			text,
			(match) => !MEANT_TWICE.has((match[1] ?? "").toLowerCase()) && !/^\d+$/.test(match[1] ?? ""),
		),
		...found(PASSIVE, "passive", text),
		...found(phrases.filler, "filler", text),
	];
	for (const each of candidates)
		if (!kept.some((other) => each.from < other.to && other.from < each.to)) kept.push(each);
	return kept.sort((a, b) => a.from - b.from);
}
