// Live's look (`live-shared.ts`): the text in the preview's type (the prose font, its sizes and spacing), code in the
// code font, and the parts Live draws (headings, links, tags, bullets, boxes, rules, quotes, callouts, blocks). On only
// while Live is, in the editor's `LIVE` compartment; Write keeps its own look (`writing.ts`), marks in sight.
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import type { Extension } from "@codemirror/state";
import { EditorView } from "@codemirror/view";
import { tags } from "@lezer/highlight";
import { CALLOUT } from "./live-inline.ts";
import { LIVE } from "./live-shared.ts";

/** The code font, as the preview's code blocks have it. */
const CODE = "var(--semantic-typography-code-primary-font-family)";

/** A heading line's type, by level: the preview's headings' (Elanor's app headings) in the prose font. */
function headingOf(level: number): Record<string, string> {
	return {
		font: `var(--semantic-typography-heading-app-${level})`,
		fontFamily: "var(--semantic-typography-prose-primary-font-family)",
		letterSpacing: `var(--semantic-typography-heading-app-${level}-letter-spacing)`,
		paddingBlock: level <= 2 ? "0.6em 0.2em" : "0.4em 0.1em",
	};
}

const headings = Object.fromEntries(
	[1, 2, 3, 4, 5, 6].map((level) => [`&.${LIVE.root} .cm-line.${LIVE.heading(level)}`, headingOf(level)]),
);

/** Each heading's words take the line's size, not Write's (`writing.ts` sizes the heading's words themselves). */
const headingWords = [1, 2, 3, 4, 5, 6]
	.map((level) => `&.${LIVE.root} .cm-line.${LIVE.heading(level)} span`)
	.join(", ");

const LOOK = EditorView.theme({
	// The prose's type for the text; the lines keep their own padding (Write's), so the caret lands as it does there.
	[`&.${LIVE.root} .cm-content, &.${LIVE.root} .cm-line`]: {
		fontFamily: "var(--semantic-typography-prose-primary-font-family)",
		fontSize: "var(--semantic-typography-prose-primary-font-size, 1rem)",
		lineHeight: "var(--semantic-typography-prose-primary-line-height, 1.6)",
		letterSpacing: "var(--semantic-typography-prose-primary-letter-spacing, normal)",
	},
	...headings,
	[headingWords]: { fontSize: "inherit", lineHeight: "inherit", fontWeight: "inherit" },
	// Code stays in the code font: a fence's lines (shown as written), a table's (its columns line up), the YAML.
	[`&.${LIVE.root} .cm-line:is(.md-code, .md-table, .${LIVE.codeLine})`]: { fontFamily: CODE, fontSize: "0.9em" },
	[`.${LIVE.hidden}`]: { display: "none" },
	[`.${LIVE.link}`]: {
		color: "var(--semantic-color-text-link)",
		textDecoration: "underline",
		textUnderlineOffset: "0.15em",
		cursor: "pointer",
	},
	[`.${LIVE.link} *`]: { color: "inherit" },
	[`.${LIVE.tag}`]: {
		padding: "0 0.4em",
		borderRadius: "999px",
		backgroundColor: "var(--semantic-color-background-fill-secondary)",
		color: "var(--semantic-color-text-link)",
		fontSize: "0.9em",
	},
	[`.${LIVE.highlight}`]: {
		backgroundColor: "var(--semantic-color-background-fill-secondary-warning, #fff3a0)",
		color: "inherit",
		borderRadius: "2px",
	},
	[`.${LIVE.bullet}`]: {
		display: "inline-block",
		minWidth: "1.2em",
		color: "var(--semantic-color-text-secondary)",
		textAlign: "center",
	},
	[`.${LIVE.checkbox}`]: {
		margin: "0 0.35em 0 0",
		verticalAlign: "-0.1em",
		cursor: "pointer",
		accentColor: "var(--semantic-color-text-link)",
	},
	[`.${LIVE.rule}`]: {
		display: "inline-block",
		width: "100%",
		verticalAlign: "middle",
		borderTop: "1px solid var(--semantic-color-border-primary)",
	},
	[`&.${LIVE.root} .cm-line.${LIVE.quote}`]: {
		borderInlineStart: "3px solid var(--semantic-color-border-primary)",
		paddingInlineStart: "12px",
		color: "var(--semantic-color-text-secondary)",
	},
	// A callout: its lines a tinted box, its kind a small bold label before its title.
	[`&.${LIVE.root} .cm-line.${CALLOUT.line}`]: {
		borderInlineStart: "3px solid var(--semantic-color-border-information)",
		paddingInlineStart: "12px",
		backgroundColor: "var(--semantic-color-background-fill-secondary-information)",
		color: "var(--semantic-color-text-primary)",
	},
	[`&.${LIVE.root} .cm-line.${CALLOUT.line}[data-callout="warning"], &.${LIVE.root} .cm-line.${CALLOUT.line}[data-callout="caution"]`]:
		{
			borderInlineStartColor: "var(--semantic-color-border-warning)",
			backgroundColor: "var(--semantic-color-background-fill-secondary-warning)",
		},
	[`&.${LIVE.root} .cm-line.${CALLOUT.line}:is([data-callout="danger"], [data-callout="error"], [data-callout="bug"])`]:
		{
			borderInlineStartColor: "var(--semantic-color-border-negative)",
			backgroundColor: "var(--semantic-color-background-fill-secondary-negative)",
		},
	[`&.${LIVE.root} .cm-line.${CALLOUT.line}:is([data-callout="tip"], [data-callout="success"], [data-callout="check"])`]:
		{
			borderInlineStartColor: "var(--semantic-color-border-positive)",
			backgroundColor: "var(--semantic-color-background-fill-secondary-positive)",
		},
	[`.${CALLOUT.kind}`]: {
		marginInlineEnd: "0.5em",
		fontSize: "0.8em",
		fontWeight: "bold",
		letterSpacing: "0.04em",
		textTransform: "uppercase",
	},
	[`.${CALLOUT.title}`]: { fontWeight: "bold" },
	// A block drawn whole (a table, a diagram, a formula, a Jira block): the preview's look, in the editor's flow.
	[`.${LIVE.block}`]: {
		margin: "var(--semantic-dimension-space-flow-small, 0.75em) 0",
		padding: "0 2px",
		cursor: "text",
		whiteSpace: "normal",
		fontFamily: "var(--semantic-typography-prose-primary-font-family)",
		overflowX: "auto",
	},
	[`.${LIVE.block} :is(pre, code)`]: { fontFamily: CODE },
	[`.${LIVE.picture} img`]: { maxWidth: "100%" },
});

/** Inline code in the code font, as the preview has it (Write's highlighting only colours it). */
const CODE_WORDS = syntaxHighlighting(
	HighlightStyle.define([{ tag: tags.monospace, fontFamily: CODE, fontSize: "0.9em" }]),
);

/** Live's look, for the editor's `LIVE` compartment. */
export const LIVE_THEME: Extension = [LOOK, CODE_WORDS];
