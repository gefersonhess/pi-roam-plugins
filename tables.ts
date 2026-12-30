import type { Edit } from "./typing.ts";

type Align = "" | "left" | "center" | "right";

/** A Markdown table as cells, so that a change never has to count pipes. The heading is row 0. */
export type Table = {
	readonly indent: string;
	readonly rows: readonly (readonly string[])[];
	readonly aligns: readonly Align[];
};

/** A table of a text and the cell the caret is in. `from` and `to` are its place in the text. */
export type TableHere = {
	readonly table: Table;
	readonly row: number;
	readonly column: number;
	readonly from: number;
	readonly to: number;
};

type Moved = { readonly table: Table; readonly row: number; readonly column: number };

const ROW = /^[ \t]*\|/;
const DASHES = /^[ \t]*\|?[ \t]*:?-+:?[ \t]*(\|[ \t]*:?-+:?[ \t]*)*\|?[ \t]*$/;
const PIPE = /(?<!\\)\|/g;
const NUMBER = /^[-+]?[\d.,]+%?$/;
const WIDTH_MIN = 3;

function cellsOf(line: string): string[] {
	const cells = line.trim().replace(/^\|/, "").split(PIPE);
	if (cells.at(-1)?.trim() === "") cells.pop();
	return cells.map((cell) => cell.trim());
}

const toWidth = (cells: readonly string[], width: number) => Array.from({ length: width }, (_, i) => cells[i] ?? "");

function alignOf(dashes: string): Align {
	const [isLeft, isRight] = [dashes.startsWith(":"), dashes.endsWith(":")];
	return isLeft && isRight ? "center" : isRight ? "right" : isLeft ? "left" : "";
}

export function tableAt(text: string, caret: number): TableHere | undefined {
	const lines = text.split("\n");
	const at = text.slice(0, caret).split("\n").length - 1;
	const isRow = (line: string | undefined) => line !== undefined && ROW.test(line);
	if (!isRow(lines[at])) return undefined;
	let [first, last] = [at, at];
	while (isRow(lines[first - 1])) first--;
	while (isRow(lines[last + 1])) last++;
	const dashes = lines[first + 1];
	if (first === last || dashes === undefined || !DASHES.test(dashes)) return undefined;
	const aligns = cellsOf(dashes).map(alignOf);
	const written = lines.slice(first, last + 1);
	const from = lines.slice(0, first).join("\n").length + (first === 0 ? 0 : 1);
	const lineStart = text.lastIndexOf("\n", caret - 1) + 1;
	const pipes = text.slice(lineStart, caret).match(PIPE)?.length ?? 0;
	return {
		table: {
			indent: lines[first]!.match(/^[ \t]*/)![0],
			rows: written.filter((_, i) => i !== 1).map((line) => toWidth(cellsOf(line), aligns.length)),
			aligns,
		},
		row: Math.max(0, at - first - (at > first ? 1 : 0)),
		column: Math.min(aligns.length - 1, Math.max(0, pipes - 1)),
		from,
		to: from + written.join("\n").length,
	};
}

function padded(cell: string, width: number, align: Align): string {
	if (align === "right") return cell.padStart(width);
	if (align === "center") return cell.padStart(cell.length + ((width - cell.length) >> 1)).padEnd(width);
	return cell.padEnd(width);
}

function dashesOf(width: number, align: Align): string {
	const left = align === "left" || align === "center" ? ":" : "-";
	const right = align === "right" || align === "center" ? ":" : "-";
	return left + "-".repeat(width - 2) + right;
}

export function written({ indent, rows, aligns }: Table): string {
	const widths = aligns.map((_, i) => Math.max(WIDTH_MIN, ...rows.map((row) => row[i]!.length)));
	const line = (cells: readonly string[]) => `${indent}| ${cells.join(" | ")} |`;
	const [heading = "", ...rest] = rows.map((row) => line(row.map((cell, i) => padded(cell, widths[i]!, aligns[i]!))));
	return [heading, line(aligns.map((align, i) => dashesOf(widths[i]!, align))), ...rest].join("\n");
}

/** Where the words of a cell are in what `written` gives. */
function placeOf(text: string, row: number, column: number): readonly [number, number] {
	const lines = text.split("\n");
	const at = row === 0 ? 0 : row + 1;
	const line = lines[at]!;
	const pipes = [...line.matchAll(PIPE)].map(({ index }) => index);
	const cell = line.slice(pipes[column]! + 1, pipes[column + 1]);
	const words = cell.trim();
	const start = lines.slice(0, at).join("\n").length + (at === 0 ? 0 : 1) + pipes[column]! + 1;
	const first = start + (words === "" ? 1 : cell.indexOf(words));
	return [first, first + words.length];
}

const swapped = <T>(list: readonly T[], a: number, b: number) => list.with(a, list[b]!).with(b, list[a]!);

/** What can be done to a table from a cell: the new table and the cell to go to, or undefined where it can't be done. */
const CHANGES = {
	tidy: (now) => now,
	alignLeft: (now) => aligned(now, "left"),
	alignCenter: (now) => aligned(now, "center"),
	alignRight: (now) => aligned(now, "right"),
	addRow: rowAdded,
	addColumn: ({ table, column }) => ({
		table: {
			...table,
			rows: table.rows.map((row) => row.toSpliced(column + 1, 0, "")),
			aligns: table.aligns.toSpliced(column + 1, 0, ""),
		},
		row: 0,
		column: column + 1,
	}),
	moveRowUp: (now) => rowMoved(now, -1),
	moveRowDown: (now) => rowMoved(now, 1),
	moveColumnLeft: (now) => columnMoved(now, -1),
	moveColumnRight: (now) => columnMoved(now, 1),
	removeRow: ({ table, row, column }) =>
		row === 0
			? undefined
			: {
					table: { ...table, rows: table.rows.toSpliced(row, 1) },
					row: Math.min(row, table.rows.length - 2),
					column,
				},
	removeColumn: ({ table, row, column }) =>
		table.aligns.length === 1
			? undefined
			: {
					table: {
						...table,
						rows: table.rows.map((each) => each.toSpliced(column, 1)),
						aligns: table.aligns.toSpliced(column, 1),
					},
					row,
					column: Math.max(0, column - 1),
				},
	next: (now) => {
		const { table, row, column } = now;
		if (column + 1 < table.aligns.length) return { table, row, column: column + 1 };
		return row + 1 < table.rows.length ? { table, row: row + 1, column: 0 } : rowAdded(now);
	},
	previous: ({ table, row, column }) => {
		if (column > 0) return { table, row, column: column - 1 };
		return row > 0 ? { table, row: row - 1, column: table.aligns.length - 1 } : undefined;
	},
} satisfies Record<string, (now: Moved) => Moved | undefined>;

export type Change = keyof typeof CHANGES;

function aligned({ table, row, column }: Moved, align: Align): Moved {
	const next = table.aligns[column] === align ? "" : align;
	return { table: { ...table, aligns: table.aligns.with(column, next) }, row, column };
}

function rowAdded({ table, row }: Moved): Moved {
	const rows = table.rows.toSpliced(row + 1, 0, toWidth([], table.aligns.length));
	return { table: { ...table, rows }, row: row + 1, column: 0 };
}

function rowMoved({ table, row, column }: Moved, by: number): Moved | undefined {
	const to = row + by;
	if (row === 0 || to < 1 || to >= table.rows.length) return undefined;
	return { table: { ...table, rows: swapped(table.rows, row, to) }, row: to, column };
}

function columnMoved({ table, row, column }: Moved, by: number): Moved | undefined {
	const to = column + by;
	if (to < 0 || to >= table.aligns.length) return undefined;
	const rows = table.rows.map((each) => swapped(each, column, to));
	return { table: { ...table, rows, aligns: swapped(table.aligns, column, to) }, row, column: to };
}

/** The edit that makes `change` and goes to its cell. A step to another cell selects its words, to type over them. */
export function changed(here: TableHere, change: Change): Edit | undefined {
	const moved: Moved | undefined = CHANGES[change](here);
	if (moved === undefined) return undefined;
	const text = written(moved.table);
	const [start, end] = placeOf(text, moved.row, moved.column);
	const isStep = change === "next" || change === "previous";
	return { start: here.from, end: here.to, text, select: [here.from + (isStep ? start : end), here.from + end] };
}

/** The table that cells copied from a spreadsheet make: lines with the same number of tabs. */
export function fromCells(clipboard: string): string | undefined {
	const lines = clipboard.replace(/\r\n?/g, "\n").replace(/\n+$/, "").split("\n");
	const rows = lines.map((line) => line.split("\t").map((cell) => cell.trim().replaceAll("|", "\\|")));
	const width = rows[0]!.length;
	const isIndented = rows.every(([first]) => first === "");
	if (rows.length < 2 || width < 2 || isIndented || rows.some((row) => row.length !== width)) return undefined;
	const [, ...body] = rows;
	const isNumbers = (column: number) =>
		body.some((row) => row[column] !== "") && body.every((row) => row[column] === "" || NUMBER.test(row[column]!));
	return written({ indent: "", rows, aligns: toWidth([], width).map((_, i) => (isNumbers(i) ? "right" : "")) });
}
