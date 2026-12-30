import type { Command, EditorView } from "@codemirror/view";
import type { ReactNode } from "react";
import styles from "./editor.module.css";
import { Icon } from "./icons.tsx";
import { useSay } from "./say.ts";
import type { TableHere } from "./tables.ts";
import { led } from "./typing.ts";
import { apply, inTable, press, selectedIn } from "./writing.ts";

const lead =
	(mark: string): Command =>
	(view) =>
		apply(view, led(selectedIn(view.state), mark));

type ToolProps = {
	readonly view: EditorView;
	readonly label: string;
	readonly run: Command;
	readonly isOn?: boolean;
	readonly children: ReactNode;
};

function Tool({ view, label, run, isOn, children }: ToolProps) {
	return (
		<button aria-label={label} aria-pressed={isOn} onClick={() => run(view)} title={label} type="button">
			{children}
		</button>
	);
}

type WordsProps = { readonly view: EditorView };

/** What can be done to the selected words. */
export function WordsBar({ view }: WordsProps) {
	const { t } = useSay();
	return (
		<div aria-label={t("formatWords")} className={styles.tools} role="toolbar">
			<Tool label={t("bold")} run={press("b", { isCommand: true })} view={view}>
				<Icon shape="formatBold" />
			</Tool>
			<Tool label={t("italic")} run={press("i", { isCommand: true })} view={view}>
				<Icon shape="formatItalic" />
			</Tool>
			<Tool label={t("code")} run={press("`")} view={view}>
				<Icon shape="code" />
			</Tool>
			<Tool label={t("link")} run={press("k", { isCommand: true })} view={view}>
				<Icon shape="link" />
			</Tool>
			<hr />
			<Tool label={t("heading")} run={lead("## ")} view={view}>
				<Icon shape="formatH2" />
			</Tool>
			<Tool label={t("quote")} run={lead("> ")} view={view}>
				<Icon shape="formatQuote" />
			</Tool>
			<Tool label={t("bulletList")} run={lead("- ")} view={view}>
				<Icon shape="formatListBulleted" />
			</Tool>
			<Tool label={t("checklist")} run={lead("- [ ] ")} view={view}>
				<Icon shape="checklist" />
			</Tool>
		</div>
	);
}

type TableProps = { readonly view: EditorView; readonly here: TableHere };

/** What can be done to the table the caret is in, from its cell. */
export function TableBar({ view, here: { table, column } }: TableProps) {
	const { t } = useSay();
	const align = table.aligns[column];
	return (
		<div aria-label={t("editTable")} className={styles.tools} role="toolbar">
			<Tool isOn={align === "left"} label={t("alignLeft")} run={inTable("alignLeft")} view={view}>
				<Icon shape="formatAlignLeft" />
			</Tool>
			<Tool isOn={align === "center"} label={t("alignCenter")} run={inTable("alignCenter")} view={view}>
				<Icon shape="formatAlignCenter" />
			</Tool>
			<Tool isOn={align === "right"} label={t("alignRight")} run={inTable("alignRight")} view={view}>
				<Icon shape="formatAlignRight" />
			</Tool>
			<hr />
			<Tool label={t("moveRowUp")} run={inTable("moveRowUp")} view={view}>
				<Icon shape="arrowUpward" />
			</Tool>
			<Tool label={t("moveRowDown")} run={inTable("moveRowDown")} view={view}>
				<Icon shape="arrowDownward" />
			</Tool>
			<Tool label={t("moveColumnLeft")} run={inTable("moveColumnLeft")} view={view}>
				<Icon shape="arrowBack" />
			</Tool>
			<Tool label={t("moveColumnRight")} run={inTable("moveColumnRight")} view={view}>
				<Icon shape="arrowForward" />
			</Tool>
			<hr />
			<Tool label={t("addRow")} run={inTable("addRow")} view={view}>
				+ {t("row")}
			</Tool>
			<Tool label={t("addColumn")} run={inTable("addColumn")} view={view}>
				+ {t("column")}
			</Tool>
			<hr />
			<Tool label={t("removeRow")} run={inTable("removeRow")} view={view}>
				− {t("row")}
			</Tool>
			<Tool label={t("removeColumn")} run={inTable("removeColumn")} view={view}>
				− {t("column")}
			</Tool>
			<hr />
			<Tool label={t("tidy")} run={inTable("tidy")} view={view}>
				{t("tidyShort")}
			</Tool>
		</div>
	);
}
