// The editor's folds, as the preview shows them: which headings are folded (by their place among the note's headings,
// as `headingsOf` counts them and the preview draws them), and the preview's blocks under each hidden, up to the next
// heading of its level or above.
import { foldable, foldEffect, foldedRanges, unfoldEffect } from "@codemirror/language";
import type { EditorState } from "@codemirror/state";
import type { EditorView } from "@codemirror/view";
import type { Heading } from "./outline.ts";

/** The places (among `headings`) of the headings whose sections `state` folds. */
export function foldedHeadings(state: EditorState, headings: readonly Heading[]): readonly number[] {
	const folded: number[] = [];
	const cursor = foldedRanges(state).iter();
	for (; cursor.value !== null; cursor.next()) {
		const line = state.doc.lineAt(cursor.from);
		const index = headings.findIndex(({ at }) => at === line.from);
		if (index !== -1) folded.push(index);
	}
	return folded.sort((a, b) => a - b);
}

/** Folds or unfolds the section of `heading` in `view`. */
export function toggleHeading(view: EditorView, heading: Heading): void {
	const { state } = view;
	const line = state.doc.lineAt(heading.at);
	let open: { from: number; to: number } | undefined;
	const cursor = foldedRanges(state).iter();
	for (; cursor.value !== null; cursor.next())
		if (state.doc.lineAt(cursor.from).from === line.from) open = { from: cursor.from, to: cursor.to };
	if (open !== undefined) {
		view.dispatch({ effects: unfoldEffect.of(open) });
		return;
	}
	const range = foldable(state, line.from, line.to);
	if (range !== null) view.dispatch({ effects: foldEffect.of(range) });
}

/** The preview's headings, in order. */
export function previewHeadings(preview: HTMLElement): readonly HTMLElement[] {
	return [...preview.querySelectorAll<HTMLElement>("h1, h2, h3, h4, h5, h6")];
}

const levelOf = (element: Element) => (/^H([1-6])$/.exec(element.tagName) ? Number(element.tagName[1]) : undefined);

/** Hides the preview's blocks under each heading in `folded` (its place), and shows the rest again. */
export function foldPreview(preview: HTMLElement, folded: readonly number[]): void {
	for (const hidden of preview.querySelectorAll<HTMLElement>("[data-markdown-folded-away]")) {
		hidden.hidden = false;
		delete hidden.dataset.markdownFoldedAway;
	}
	const headings = previewHeadings(preview);
	headings.forEach((heading, index) => {
		heading.dataset.markdownFolded = folded.includes(index) ? "true" : "false";
	});
	for (const index of folded) {
		const heading = headings[index];
		const level = heading === undefined ? undefined : levelOf(heading);
		if (heading === undefined || level === undefined) continue;
		for (let next = heading.nextElementSibling; next !== null; next = next.nextElementSibling) {
			const nextLevel = levelOf(next);
			if (nextLevel !== undefined && nextLevel <= level) break;
			if (next instanceof HTMLElement) {
				next.hidden = true;
				next.dataset.markdownFoldedAway = "";
			}
		}
	}
}
