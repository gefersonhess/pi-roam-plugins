// The plugin's texts people read: the viewer's title, what the editor says about the file, and its menus and toolbars.

import { markdownPlugin } from "./plugin.ts";

const plural = (count: number, one: string, many = `${one}s`) => `${count} ${count === 1 ? one : many}`;

export const messages = markdownPlugin.messages({
	en: {
		viewer: "Editor",
		saved: "Saved",
		saving: "Saving…",
		unsaved: "Not saved yet",
		outside: "Changed outside the editor, shown here",
		merged: "Changed outside the editor too; merged with your typing and saved",
		mergedConflicts: (count: number) =>
			`Changed outside the editor on the same lines (${plural(count, "place")}): your text was kept and saved`,
		saveFailed: (error: string) => `Couldn't save: ${error}. Trying again.`,
		readOnly: "Read only: you may read this file, not change it",
		readOnlyWhere: "Read only: open it from a session's Files to edit it",
		tooLarge: "This file is too large or isn't text.",

		insertMenu: "Insert",
		heading1: "Heading 1",
		heading2: "Heading 2",
		heading3: "Heading 3",
		bulletList: "Bullet list",
		numberedList: "Numbered list",
		checklist: "Checklist",
		table: "Table",
		quote: "Quote",
		codeBlock: "Code block",
		diagram: "Diagram",
		divider: "Divider",

		formatWords: "Format",
		bold: "Bold",
		italic: "Italic",
		code: "Code",
		link: "Link",
		heading: "Heading",

		editTable: "Table",
		alignLeft: "Align left",
		alignCenter: "Align center",
		alignRight: "Align right",
		moveRowUp: "Move row up",
		moveRowDown: "Move row down",
		moveColumnLeft: "Move column left",
		moveColumnRight: "Move column right",
		addRow: "Add row",
		addColumn: "Add column",
		removeRow: "Delete row",
		removeColumn: "Delete column",
		row: "Row",
		column: "Column",
		tidy: "Line up the columns",
		tidyShort: "Line up",
	},
});
