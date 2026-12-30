// The Markdown editor in the File pane: the file's text in CodeMirror, saved to the file about a second after the
// person stops typing, and the file read again while nothing is unsaved, so a change made outside it (Neovim, an agent,
// git, sync) shows. A save that finds the file changed merges the two by lines (`merge.ts`) and saves the result.
// Without Use on the machine, or where the address doesn't say which machine shows the file, it is read only.
import { Annotation, Compartment, EditorState, type Extension, Prec, Transaction } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { Markdown } from "@earendil-works/elanor-markdown/react";
import { IconButton, Text } from "@earendil-works/elanor-react";
import { SearchIcon, useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { FileViewerProps } from "@earendil-works/pi-roam/v1/web/files";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { getCM, Vim, vim } from "@replit/codemirror-vim";
import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { MarkdownFile } from "./contract.ts";
import styles from "./editor.module.css";
import { type FieldView, FieldViews } from "./field-views.tsx";
import { FindBar, type Finding, findingIn } from "./find-bar.tsx";
import { Insertions } from "./insertions.tsx";
import { merge3 } from "./merge.ts";
import { messages } from "./messages.ts";
import { type Heading, headingsOf, sectionMoved, withoutFrontmatter } from "./outline.ts";
import { OutlineMenu } from "./outline-menu.tsx";
import { type KeyMode, VimMode } from "./preferences.ts";
import type { TableHere } from "./tables.ts";
import { TableBar, WordsBar } from "./toolbars.tsx";
import { type Edit, isInCode } from "./typing.ts";
import { type Where, whereIn } from "./where.ts";
import { apply, selectedIn, tableIn, WRITING } from "./writing.ts";

/** How long the text stays unchanged before it is saved, in milliseconds. */
const SAVE_AFTER = 800;

/** How often the file is read again while nothing is unsaved, in milliseconds. */
const READ_EVERY = 2000;

/** How far below the top of the pane a heading stops, so that the bar there doesn't cover it. */
const BELOW_BAR = 90;

/** How long after a failed save it is tried again, in milliseconds. */
const RETRY_AFTER = 4000;

/** What the editor says about the file. */
type Status =
	| { readonly kind: "saved" }
	| { readonly kind: "saving" }
	| { readonly kind: "unsaved" }
	| { readonly kind: "outside" }
	| { readonly kind: "merged"; readonly conflicts: number }
	| { readonly kind: "failed"; readonly error: string }
	| { readonly kind: "readOnly"; readonly why: "access" | "where" };

/** Marks a change that came from the file, not from the person: it starts no save. */
const FromFile = Annotation.define<boolean>();

/** The file's text and stamp as last read or written. */
type Base = { text: string; stamp: string };

/** The editor (see the file's head). */
export function MarkdownEditor({ file, onStatus }: FileViewerProps) {
	const { t } = useMessages(messages);
	const own = useAction();
	const [keyMode] = usePreference(VimMode);
	const keyModeNow = useRef(keyMode);
	// Where the file is, once, read off its download address: `undefined` while asked, `null` where it can't be told.
	const [where, setWhere] = useState<Where | null | undefined>(undefined);
	useEffect(() => {
		void own
			.overlap((ctx) => file.url("once", ctx))
			.then((url) => {
				setWhere(url.kind === "done" ? (whereIn(url.value, file.path) ?? null) : null);
			});
	}, [own, file]);
	const hold = useHeld(MarkdownFile, where ? { ...where, path: file.path } : undefined, NO_READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const action = useAction(held);
	const [status, setStatus] = useState<Status>({ kind: "saved" });
	const [text, setText] = useState<{ readonly text: string; readonly writable: boolean } | undefined>(undefined);
	const parent = useRef<HTMLDivElement>(null);
	const box = useRef<HTMLDivElement>(null);
	const [made, setMade] = useState<EditorView | undefined>(undefined);
	const [shown, setShown] = useState<Shown | undefined>(undefined);
	const view = useRef<EditorView | undefined>(undefined);
	const base = useRef<Base | undefined>(undefined);
	const busy = useRef(false);
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	const preview = useRef<HTMLElement>(null);
	const [source, setSource] = useState("");
	const [fieldView, setFieldView] = useState<FieldView>("write");
	const [finding, setFinding] = useState<Finding | null>(null);

	// The first read: through the file object (read only) where it can't be written from here, else through ours.
	const unreachable = where === null || hold.kind === "unavailable" || hold.kind === "failed";
	useEffect(() => {
		if (text !== undefined || where === undefined) return;
		if (unreachable) {
			void own
				.overlap((ctx) => file.text(ctx))
				.then((read) => {
					if (read.kind !== "done") onStatus({ kind: "failed", text: read.error });
					else if (read.value === undefined) onStatus({ kind: "failed", text: t("tooLarge") });
					else {
						setStatus({ kind: "readOnly", why: where === null ? "where" : "access" });
						setText({ text: read.value, writable: false });
					}
				});
			return;
		}
		if (held === undefined) return;
		void action
			.overlap((ctx) => held.plain.read({}, ctx))
			.then((read) => {
				if (read.kind !== "done") {
					onStatus({ kind: "failed", text: read.error });
					return;
				}
				base.current = { text: read.value.text, stamp: read.value.stamp };
				if (!read.value.writable) setStatus({ kind: "readOnly", why: "access" });
				setText({ text: read.value.text, writable: read.value.writable });
			});
	}, [text, unreachable, held, action, own, file, onStatus, t, where]);

	// Saves the text now (and again after, while it keeps changing); merges when the file changed meanwhile.
	const save = useRef<() => void>(() => {});
	save.current = () => {
		const editor = view.current;
		const from = base.current;
		if (editor === undefined || from === undefined || held === undefined) return;
		if (busy.current) return;
		const now = editor.state.doc.toString();
		if (now === from.text) {
			setStatus((was) => (was.kind === "merged" ? was : { kind: "saved" }));
			return;
		}
		busy.current = true;
		setStatus({ kind: "saving" });
		void action
			.overlap((ctx) => held.plain.write({ text: now, base: from.stamp }, ctx))
			.then((wrote) => {
				busy.current = false;
				if (wrote.kind !== "done") {
					setStatus({ kind: "failed", error: wrote.error });
					schedule(RETRY_AFTER);
					return;
				}
				const answer = wrote.value;
				if (answer.kind === "saved") {
					base.current = { text: now, stamp: answer.stamp };
					if (editor.state.doc.toString() === now) setStatus({ kind: "saved" });
					else schedule(SAVE_AFTER);
					return;
				}
				// Changed on disk since the base: merge the person's text now into the file's, and save that.
				const mine = editor.state.doc.toString();
				const merged = merge3(from.text, mine, answer.text);
				base.current = { text: answer.text, stamp: answer.stamp };
				replaceText(editor, merged.text);
				setStatus({ kind: "merged", conflicts: merged.conflicts });
				schedule(0);
			});
	};
	const schedule = (after: number) => {
		clearTimeout(timer.current);
		timer.current = setTimeout(() => save.current(), after);
	};

	// While nothing is unsaved, the file read again: a change made outside shows.
	const reread = useRef<() => void>(() => {});
	reread.current = () => {
		const editor = view.current;
		const from = base.current;
		if (editor === undefined || from === undefined || held === undefined || busy.current) return;
		if (document.visibilityState !== "visible") return;
		if (editor.state.doc.toString() !== from.text) return;
		busy.current = true;
		void action
			.overlap((ctx) => held.plain.read({}, ctx))
			.then((read) => {
				busy.current = false;
				if (read.kind !== "done" || read.value.stamp === base.current?.stamp) return;
				const unsaved = editor.state.doc.toString() !== base.current?.text;
				base.current = { text: read.value.text, stamp: read.value.stamp };
				// Typed while it was read: the next save merges.
				if (unsaved) return;
				replaceText(editor, read.value.text);
				setStatus({ kind: "outside" });
			});
	};
	useEffect(() => {
		const every = setInterval(() => reread.current(), READ_EVERY);
		return () => clearInterval(every);
	}, []);

	// The editor, once the text is read: CodeMirror in a shadow root (the page's CSP refuses the `<style>` it would add
	// to the document; adopted style sheets it allows). Made once per text read; what it calls is read through refs.
	// biome-ignore lint/correctness/useExhaustiveDependencies: made once per text read, the rest read through refs
	useLayoutEffect(() => {
		const element = parent.current;
		if (element === null || text === undefined) return;
		// The box says it is a text field: focus inside a shadow root shows the page only its host, and the page's keys
		// (Pi Roam's shortcuts, the Vim plugin's) leave plain presses alone only in a text field.
		element.setAttribute("role", "textbox");
		element.setAttribute("aria-multiline", "true");
		element.setAttribute("aria-label", file.name);
		const shadow = element.shadowRoot ?? shadowOf(element);
		const holder = element.ownerDocument.createElement("div");
		shadow.append(holder);
		const editor = new EditorView({
			parent: holder,
			root: shadow,
			state: EditorState.create({
				doc: text.text,
				extensions: [
					EditorState.lineSeparator.of("\n"),
					// Vim first and highest: in Normal mode its keys come before the typing help's.
					KEYS.of(keysFor(keyModeNow.current)),
					WRITABLE.of(writableAs(text.writable)),
					Prec.highest(
						keymap.of([
							{
								key: "Mod-s",
								preventDefault: true,
								run: () => {
									schedule(0);
									return true;
								},
							},
							{
								key: "Mod-f",
								preventDefault: true,
								run: (each) => {
									setFinding(findingIn(each));
									return true;
								},
							},
						]),
					),
					WRITING,
					EditorView.updateListener.of((update) => {
						if (update.docChanged || update.selectionSet || update.focusChanged || update.geometryChanged)
							update.view.requestMeasure({
								key: box,
								read: (each) => (box.current === null ? undefined : shownIn(each, box.current)),
								write: (next) => setShown(next),
							});
						if (!update.docChanged) return;
						setSource(update.state.doc.toString());
						if (update.transactions.every((each) => each.annotation(FromFile) === true)) return;
						setStatus({ kind: "unsaved" });
						schedule(SAVE_AFTER);
					}),
				],
			}),
		});
		view.current = editor;
		SAVES.set(editor, () => schedule(0));
		setMade(editor);
		setSource(text.text);
		onStatus({ kind: "shown" });
		return () => {
			view.current = undefined;
			setMade(undefined);
			editor.destroy();
			holder.remove();
		};
	}, [text]);

	// The key mode follows the person's preference, in every open editor at once.
	useEffect(() => {
		keyModeNow.current = keyMode;
		made?.dispatch({ effects: KEYS.reconfigure(keysFor(keyMode)) });
	}, [made, keyMode]);

	// Unsaved text is saved when the pane goes.
	useEffect(
		() => () => {
			clearTimeout(timer.current);
			save.current();
		},
		[],
	);

	// The preview, the outline and moving sections: over the text as typed, a step behind while typing goes on.
	const shownText = useDeferredValue(source);
	const headings = useMemo(() => headingsOf(shownText), [shownText]);
	const read = useMemo(() => withoutFrontmatter(shownText), [shownText]);
	const look = (to: FieldView) => {
		setFieldView(to);
		if (to === "read") setFinding(null);
	};
	const go = ({ at, start }: Heading) => {
		if (fieldView === "read") {
			preview.current?.querySelectorAll("h1, h2, h3, h4, h5, h6")[start]?.scrollIntoView();
			return;
		}
		made?.focus();
		made?.dispatch({
			selection: { anchor: at },
			effects: EditorView.scrollIntoView(at, { y: "start", yMargin: BELOW_BAR }),
		});
	};
	const move = (index: number, by: -1 | 1) => {
		const edit =
			made === undefined || made.state.readOnly ? undefined : sectionMoved(made.state.doc.toString(), index, by);
		if (made === undefined || edit === undefined) return undefined;
		apply(made, edit);
		return edit.select[0];
	};
	const writable = text?.writable === true;

	// What the bar says for the status.
	const say = (status: Status): string => {
		switch (status.kind) {
			case "saved":
				return t("saved");
			case "saving":
				return t("saving");
			case "unsaved":
				return t("unsaved");
			case "outside":
				return t("outside");
			case "merged":
				return status.conflicts === 0 ? t("merged") : t("mergedConflicts", status.conflicts);
			case "failed":
				return t("saveFailed", status.error);
			case "readOnly":
				return status.why === "where" ? t("readOnlyWhere") : t("readOnly");
		}
	};

	return (
		<div className={styles.editor} data-markdown-editor="">
			<div className={styles.bar} data-markdown-status={status.kind}>
				<Text className={styles.status}>{say(status)}</Text>
				<OutlineMenu headings={headings} onGo={go} {...(writable && { onMove: move })} />
				{fieldView !== "read" && made !== undefined && (
					<IconButton
						aria-label={t("findAndReplace")}
						onClick={() => setFinding(findingIn(made))}
						title={t("findAndReplace")}
					>
						<SearchIcon />
					</IconButton>
				)}
				<FieldViews onChange={look} value={fieldView} />
				{finding !== null && <FindBar finding={finding} onClose={() => setFinding(null)} />}
			</div>
			<div className={styles.panes} data-view={fieldView}>
				<div className={styles.box} hidden={fieldView === "read"} ref={box}>
					<div className={styles.text} ref={parent} />
					{made !== undefined && shown !== undefined && (
						// biome-ignore lint/a11y/noStaticElementInteractions: a press here must leave the focus in the text
						<div
							className={styles.floating}
							data-above={shown.isAbove || undefined}
							data-kind={shown.help.kind}
							onMouseDown={(event) => event.preventDefault()}
							role="presentation"
							style={{ insetBlockStart: shown.top }}
						>
							<span style={{ flexBasis: shown.left }} />
							<div>
								{shown.help.kind === "insertions" && (
									<Insertions
										from={shown.help.from}
										onChoose={(edit: Edit) => {
											setShown(undefined);
											apply(made, edit);
										}}
										onClose={() => setShown(undefined)}
										view={made}
										words={shown.help.words}
									/>
								)}
								{shown.help.kind === "table" && <TableBar here={shown.help.here} view={made} />}
								{shown.help.kind === "words" && <WordsBar view={made} />}
							</div>
						</div>
					)}
				</div>
				<article aria-label={t("preview")} className={styles.preview} hidden={fieldView === "write"} ref={preview}>
					<Markdown text={read} />
				</article>
			</div>
		</div>
	);
}

/** What `useHeld` reads of a file: no state member. */
const NO_READ = [] as const;

/** Whether the editor may change the text. */
const WRITABLE = new Compartment();

/** How the editor takes keys: Vim's or none of its own. */
const KEYS = new Compartment();

/** What saves each open editor at once: Vim's `:w` reaches its editor's through this. */
const SAVES = new WeakMap<EditorView, () => void>();

// `:w` (and `:write`) saves; `:wq`, `:x` save too: the pane stays open, a file pane is closed by its tab.
for (const [name, short] of [
	["write", "w"],
	["wq", "wq"],
	["xit", "x"],
] as const)
	Vim.defineEx(name, short, (cm: { readonly cm6?: EditorView }) => {
		if (cm.cm6 !== undefined) SAVES.get(cm.cm6)?.();
	});

/** The extensions for key mode `mode`: Vim with its mode line, or nothing. */
function keysFor(mode: KeyMode): Extension {
	return mode === "vim" ? Prec.highest(vim({ status: true })) : [];
}

/** Whether `view` is in Vim's Insert mode (or not in Vim at all): where the typing help shows. */
function isTyping(view: EditorView): boolean {
	const state = getCM(view)?.state.vim as { readonly insertMode?: boolean; readonly visualMode?: boolean } | undefined;
	return state === undefined || state === null || state.insertMode === true || state.visualMode === true;
}

/** The editor's read-only state for `writable`. */
function writableAs(writable: boolean): Extension {
	return [EditorState.readOnly.of(!writable), EditorView.editable.of(writable)];
}

/**
 * Replaces `editor`'s text with `text` as one change over the stretch that differs (the common start and end kept), so
 * the person's cursor and selection stay where they were; from the file, so it starts no save and no undo step.
 */
function replaceText(editor: EditorView, text: string): void {
	const now = editor.state.doc.toString();
	if (now === text) return;
	let start = 0;
	while (start < now.length && start < text.length && now[start] === text[start]) start++;
	let end = 0;
	while (
		end < now.length - start &&
		end < text.length - start &&
		now[now.length - 1 - end] === text[text.length - 1 - end]
	)
		end++;
	editor.dispatch({
		changes: { from: start, to: now.length - end, insert: text.slice(start, text.length - end) },
		annotations: [FromFile.of(true), Transaction.addToHistory.of(false)],
	});
}

/** `element`'s shadow root, sized by its content. */
function shadowOf(element: HTMLElement): ShadowRoot {
	const shadow = element.attachShadow({ mode: "open" });
	const host = new CSSStyleSheet();
	host.replaceSync(":host { display: block; }");
	shadow.adoptedStyleSheets = [host];
	return shadow;
}

/** What `/` on a line of its own typed so far. */
const INSERTED = /^\/([\p{L}\p{N} ]*)$/u;

/** The room a toolbar needs above its text, and a menu below or above the caret. */
const BAR_ROOM = 120;
const MENU_ROOM = 320;

/** What helps where the caret is: the `/` menu, a table's toolbar, or the selected words'. `at`: where it shows. */
type Help = { readonly at: number } & (
	| { readonly kind: "insertions"; readonly from: number; readonly words: string }
	| { readonly kind: "table"; readonly here: TableHere }
	| { readonly kind: "words" }
);

/** A help shown, and where in the editor's box. */
type Shown = { readonly help: Help; readonly left: number; readonly top: number; readonly isAbove: boolean };

/** The help for `state`'s selection, if any (Marginalia's Markdown field's rule, without its document links). */
function helpIn(state: EditorState): Help | undefined {
	if (state.readOnly) return undefined;
	const { from, to, head, empty } = state.selection.main;
	if (empty) {
		const line = state.doc.lineAt(head);
		const before = state.sliceDoc(line.from, head);
		const inserted = head === line.to ? INSERTED.exec(before) : null;
		if (inserted !== null && !isInCode(selectedIn(state)))
			return { kind: "insertions", at: line.from, from: line.from, words: inserted[1] ?? "" };
	}
	const here = tableIn(state);
	if (here !== undefined) return { kind: "table", at: here.from, here };
	return state.sliceDoc(from, to).trim() === "" ? undefined : { kind: "words", at: from };
}

/** What to show, and where in `box`: a toolbar above its text, where it hides nothing being written. */
function shownIn(view: EditorView, box: HTMLElement): Shown | undefined {
	const help = view.hasFocus && isTyping(view) ? helpIn(view.state) : undefined;
	if (help === undefined) return undefined;
	const { left, top } = box.getBoundingClientRect();
	const { from, to } = view.state.selection.main;
	const above = view.coordsAtPos(help.at);
	const below = view.coordsAtPos(help.kind === "words" ? to : help.kind === "table" ? from : help.at);
	if (above === null || below === null) return undefined;
	const viewport = window.visualViewport;
	const offsetTop = viewport?.offsetTop ?? 0;
	const height = viewport?.height ?? window.innerHeight;
	const isBar = help.kind === "table" || help.kind === "words";
	const isTouch = matchMedia("(pointer: coarse)").matches;
	const isAbove = isBar
		? above.top > BAR_ROOM && !(help.kind === "words" && isTouch)
		: offsetTop + height - below.bottom < MENU_ROOM && above.top - offsetTop > MENU_ROOM;
	const at = isAbove ? above : below;
	return { help, left: Math.max(0, at.left - left), top: (isAbove ? at.top : at.bottom) - top, isAbove };
}
