import type { EditorView } from "@codemirror/view";
import { Choices } from "./choices.tsx";
import { useSay } from "./say.ts";
import { asBlock, type Edit } from "./typing.ts";
import { selectedIn } from "./writing.ts";

export const FIRST_DIAGRAM = '```mermaid\nflowchart LR\n  A["First step"] --> B["Next step"]\n```';
const FIRST_TABLE = "| Column 1 | Column 2 |\n| -------- | -------- |\n|          |          |";

type Insertion = { readonly name: Name; readonly sign: string; readonly text: string } & {
	/** Stands apart from the text around it, with this part of it selected. */
	readonly select?: readonly [number, number];
};
type Name = (typeof NAMES)[number];

const NAMES = [
	"heading1",
	"heading2",
	"heading3",
	"bulletList",
	"numberedList",
	"checklist",
	"table",
	"quote",
	"codeBlock",
	"diagram",
	"divider",
] as const;

const wordsAt = (text: string, words: string) => [text.indexOf(words), text.indexOf(words) + words.length] as const;

const INSERTIONS: readonly Insertion[] = [
	{ name: "heading1", sign: "#", text: "# " },
	{ name: "heading2", sign: "##", text: "## " },
	{ name: "heading3", sign: "###", text: "### " },
	{ name: "bulletList", sign: "-", text: "- " },
	{ name: "numberedList", sign: "1.", text: "1. " },
	{ name: "checklist", sign: "- [ ]", text: "- [ ] " },
	{ name: "table", sign: "| |", text: FIRST_TABLE, select: wordsAt(FIRST_TABLE, "Column 1") },
	{ name: "quote", sign: ">", text: "> " },
	{ name: "codeBlock", sign: "```", text: "```\n\n```", select: [4, 4] },
	{ name: "diagram", sign: "mermaid", text: FIRST_DIAGRAM, select: wordsAt(FIRST_DIAGRAM, "First step") },
	{ name: "divider", sign: "---", text: "---\n\n", select: [5, 5] },
];

type Props = {
	readonly view: EditorView;
	/** What was typed after `/`. */
	readonly words: string;
	/** Where the line with the `/` begins. */
	readonly from: number;
	readonly onChoose: (edit: Edit) => void;
	readonly onClose: () => void;
};

/** What `/` on an empty line can put there. */
export function Insertions({ view, words, from, onChoose, onClose }: Props) {
	const { t } = useSay();
	const sought = words.toLowerCase();
	const found = INSERTIONS.filter(({ name }) => ` ${t(name).toLowerCase()}`.includes(` ${sought}`));
	const choose = ({ text, select }: Insertion) => {
		const on = { ...selectedIn(view.state), start: from };
		const caret = from + text.length;
		onChoose(select === undefined ? { ...on, text, select: [caret, caret] } : asBlock(on, text, select));
	};
	if (found.length === 0) return null;
	return (
		<Choices
			choices={found.map((insertion) => ({
				key: insertion.name,
				face: (
					<>
						<span>{t(insertion.name)}</span>
						<code>{insertion.sign}</code>
					</>
				),
				choose: () => choose(insertion),
			}))}
			label={t("insertMenu")}
			onClose={onClose}
			view={view}
		/>
	);
}
