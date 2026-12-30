import {
	closeSearchPanel,
	findNext,
	findPrevious,
	openSearchPanel,
	replaceAll,
	replaceNext,
	SearchQuery,
	setSearchQuery,
} from "@codemirror/search";
import type { EditorState } from "@codemirror/state";
import { type Command, EditorView } from "@codemirror/view";
import { Button, IconButton, Input } from "@earendil-works/elanor-react";
import { ArrowDownwardIcon, ArrowUpwardIcon, CloseIcon } from "@earendil-works/pi-roam/v1/web";
import { type KeyboardEvent, useEffect, useReducer, useRef, useState } from "react";
import styles from "./editor.module.css";
import { useSay } from "./say.ts";

/** A stretch of the text, from `start` up to `end`. */
type Range = { readonly start: number; readonly end: number };

/** What to look for in `view` at first: the words selected there, or nothing. */
export type Finding = { readonly view: EditorView; readonly words: string };

export function findingIn(view: EditorView): Finding {
	const { from, to } = view.state.selection.main;
	const words = view.state.sliceDoc(from, to);
	return { view, words: words.includes("\n") ? "" : words };
}

type Sought = { readonly search: string; readonly replace: string; readonly caseSensitive: boolean };
type Props = { readonly finding: Finding; readonly onClose: () => void };

/** Finds words in a draft, and replaces them. */
export function FindBar({ finding, onClose }: Props) {
	const { t } = useSay();
	const { view } = finding;
	const bar = useRef<HTMLElement>(null);
	const [sought, setSought] = useState<Sought>({ search: finding.words, replace: "", caseSensitive: false });
	const [, countAgain] = useReducer((n: number) => n + 1, 0);
	useEffect(() => {
		const { view, words } = finding;
		openSearchPanel(view);
		seek(view, { search: words, replace: "", caseSensitive: false });
		const input = bar.current?.querySelector("input");
		input?.focus({ preventScroll: true });
		input?.select();
		return () => void closeSearchPanel(view);
	}, [finding]);

	const change = (patch: Partial<Sought>) => {
		const next = { ...sought, ...patch };
		setSought(next);
		if (patch.replace === undefined) seek(view, next);
		else view.dispatch({ effects: setSearchQuery.of(queryOf(next)) });
	};
	const run = (command: Command) => () => {
		command(view);
		countAgain();
	};
	const close = () => {
		onClose();
		view.focus();
	};
	const onKeyDown = (event: KeyboardEvent) => {
		if (event.key === "Escape") close();
		else if (event.key.toLowerCase() === "f" && (event.metaKey || event.ctrlKey))
			bar.current?.querySelector("input")?.select();
		else return;
		event.preventDefault();
		event.stopPropagation();
	};
	const enter = (command: Command) => (event: KeyboardEvent) => {
		if (event.key !== "Enter" || event.nativeEvent.isComposing) return;
		event.preventDefault();
		run(command)();
	};
	const { from, to } = view.state.selection.main;
	const matches = matchesIn(view.state, queryOf(sought));
	const at = matches.findIndex(({ start, end }) => start === from && end === to) + 1;
	const isLost = matches.length === 0;
	return (
		<search aria-label={t("findAndReplace")} className={styles.find} onKeyDown={onKeyDown} ref={bar}>
			<div>
				<Input
					aria-label={t("find")}
					onChange={({ target }) => change({ search: target.value })}
					onKeyDown={(event) => enter(event.shiftKey ? findPrevious : findNext)(event)}
					placeholder={t("find")}
					value={sought.search}
				/>
				<output>{sought.search !== "" && t("found", at, matches.length)}</output>
				<Button
					aria-label={t("matchCase")}
					aria-pressed={sought.caseSensitive}
					hierarchy={sought.caseSensitive ? "secondary" : "tertiary"}
					onClick={() => change({ caseSensitive: !sought.caseSensitive })}
					title={t("matchCase")}
				>
					Aa
				</Button>
				<IconButton aria-label={t("previousMatch")} disabled={isLost} onClick={run(findPrevious)}>
					<ArrowUpwardIcon />
				</IconButton>
				<IconButton aria-label={t("nextMatch")} disabled={isLost} onClick={run(findNext)}>
					<ArrowDownwardIcon />
				</IconButton>
				<IconButton aria-label={t("closeFind")} onClick={close}>
					<CloseIcon />
				</IconButton>
			</div>
			<div>
				<Input
					aria-label={t("replaceWith")}
					onChange={({ target }) => change({ replace: target.value })}
					onKeyDown={enter(replaceNext)}
					placeholder={t("replaceWith")}
					value={sought.replace}
				/>
				<Button disabled={isLost} hierarchy="tertiary" onClick={run(replaceNext)}>
					{t("replace")}
				</Button>
				<Button disabled={isLost} hierarchy="tertiary" onClick={run(replaceAll)}>
					{t("replaceAll")}
				</Button>
			</div>
		</search>
	);
}

const queryOf = (sought: Sought) => new SearchQuery({ ...sought, literal: true });

function matchesIn(state: EditorState, query: SearchQuery): readonly Range[] {
	if (!query.valid) return [];
	const matches: Range[] = [];
	const cursor = query.getCursor(state);
	for (let next = cursor.next(); !next.done; next = cursor.next())
		matches.push({ start: next.value.from, end: next.value.to });
	return matches;
}

/** Marks what is sought, and goes to the first one from the caret on. */
function seek(view: EditorView, sought: Sought): void {
	const query = queryOf(sought);
	const matches = matchesIn(view.state, query);
	const match = matches.find(({ start }) => start >= view.state.selection.main.from) ?? matches[0];
	view.dispatch({
		...(match !== undefined && { selection: { anchor: match.start, head: match.end } }),
		effects: [
			setSearchQuery.of(query),
			...(match === undefined ? [] : [EditorView.scrollIntoView(match.start, { y: "center" })]),
		],
	});
}
