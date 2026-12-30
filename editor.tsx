// The Markdown editor in the File pane: the file's text in CodeMirror, saved to the file about a second after the
// person stops typing, and the file read again while nothing is unsaved, so a change made outside it (Neovim, an agent,
// git, sync) shows. A save that finds the file changed merges the two by lines (`merge.ts`) and saves the result.
// Without Use on the machine, or where the address doesn't say which machine shows the file, it is read only.
import { defaultKeymap, history, historyKeymap, indentWithTab } from "@codemirror/commands";
import { markdown, markdownLanguage } from "@codemirror/lang-markdown";
import { HighlightStyle, syntaxHighlighting } from "@codemirror/language";
import { Annotation, Compartment, EditorState, type Extension, Transaction } from "@codemirror/state";
import { EditorView, keymap } from "@codemirror/view";
import { Text } from "@earendil-works/elanor-react";
import { useAction, useHeld, useMessages } from "@earendil-works/pi-roam/v1/web";
import type { FileViewerProps } from "@earendil-works/pi-roam/v1/web/files";
import { tags } from "@lezer/highlight";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { MarkdownFile } from "./contract.ts";
import styles from "./editor.module.css";
import { merge3 } from "./merge.ts";
import { messages } from "./messages.ts";
import { whereIn } from "./where.ts";

/** How long the text stays unchanged before it is saved, in milliseconds. */
const SAVE_AFTER = 800;

/** How often the file is read again while nothing is unsaved, in milliseconds. */
const READ_EVERY = 2000;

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
	// Read once, when the pane opens: the File pane it opens in is the one the address shows.
	const [where] = useState(() => whereIn(window.location.pathname, file.path));
	const hold = useHeld(MarkdownFile, where === undefined ? undefined : { ...where, path: file.path }, NO_READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const action = useAction(held);
	const own = useAction();
	const [status, setStatus] = useState<Status>({ kind: "saved" });
	const [text, setText] = useState<{ readonly text: string; readonly writable: boolean } | undefined>(undefined);
	const parent = useRef<HTMLDivElement>(null);
	const view = useRef<EditorView | undefined>(undefined);
	const base = useRef<Base | undefined>(undefined);
	const busy = useRef(false);
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

	// The first read: through the file object (read only) where it can't be written from here, else through ours.
	const unreachable = where === undefined || hold.kind === "unavailable" || hold.kind === "failed";
	useEffect(() => {
		if (text !== undefined) return;
		if (unreachable) {
			void own
				.overlap((ctx) => file.text(ctx))
				.then((read) => {
					if (read.kind !== "done") onStatus({ kind: "failed", text: read.error });
					else if (read.value === undefined) onStatus({ kind: "failed", text: t("tooLarge") });
					else {
						setStatus({ kind: "readOnly", why: where === undefined ? "where" : "access" });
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
					WRITABLE.of(writableAs(text.writable)),
					EditorView.lineWrapping,
					history(),
					keymap.of([
						{
							key: "Mod-s",
							preventDefault: true,
							run: () => {
								schedule(0);
								return true;
							},
						},
						indentWithTab,
						...defaultKeymap,
						...historyKeymap,
					]),
					markdown({ base: markdownLanguage }),
					syntaxHighlighting(COLOURS),
					THEME,
					EditorView.updateListener.of((update) => {
						if (!update.docChanged) return;
						if (update.transactions.every((each) => each.annotation(FromFile) === true)) return;
						setStatus({ kind: "unsaved" });
						schedule(SAVE_AFTER);
					}),
				],
			}),
		});
		view.current = editor;
		onStatus({ kind: "shown" });
		return () => {
			view.current = undefined;
			editor.destroy();
			holder.remove();
		};
	}, [text]);

	// Unsaved text is saved when the pane goes.
	useEffect(
		() => () => {
			clearTimeout(timer.current);
			save.current();
		},
		[],
	);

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
			</div>
			<div className={styles.text} ref={parent} />
		</div>
	);
}

/** What `useHeld` reads of a file: no state member. */
const NO_READ = [] as const;

/** Whether the editor may change the text. */
const WRITABLE = new Compartment();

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

/** The text's look: the page's fonts and colours, headings larger, code in the code face. */
const THEME = EditorView.theme({
	"&": {
		color: "var(--semantic-color-text-primary)",
		backgroundColor: "transparent",
		fontFamily: "var(--semantic-font-family-ui, system-ui)",
		fontSize: "15px",
	},
	"&.cm-focused": { outline: "none" },
	".cm-content": {
		fontFamily: "var(--semantic-font-family-ui, system-ui)",
		lineHeight: "1.65",
		padding: "16px 0 64px",
		maxWidth: "760px",
		margin: "0 auto",
		caretColor: "var(--semantic-color-text-primary)",
	},
	".cm-line": { padding: "0 24px" },
	".cm-cursor": { borderLeftColor: "var(--semantic-color-text-primary)" },
	"&.cm-focused .cm-selectionBackground, .cm-selectionBackground, ::selection": {
		backgroundColor: "color-mix(in srgb, var(--semantic-color-text-link, #1f62d0) 22%, transparent)",
	},
});

/** Markdown's parts: headings by level, emphasis, links, code and the marks around them quieter. */
const COLOURS = HighlightStyle.define([
	{ tag: tags.heading1, fontSize: "1.7em", fontWeight: "700", lineHeight: "1.3" },
	{ tag: tags.heading2, fontSize: "1.35em", fontWeight: "700" },
	{ tag: tags.heading3, fontSize: "1.15em", fontWeight: "700" },
	{ tag: [tags.heading4, tags.heading5, tags.heading6], fontWeight: "700" },
	{ tag: tags.strong, fontWeight: "700" },
	{ tag: tags.emphasis, fontStyle: "italic" },
	{ tag: tags.strikethrough, textDecoration: "line-through" },
	{ tag: [tags.link, tags.url], color: "var(--semantic-color-text-link, #1f62d0)" },
	{
		tag: tags.monospace,
		fontFamily: "var(--semantic-font-family-code, ui-monospace, monospace)",
		fontSize: "0.92em",
	},
	{
		tag: [tags.processingInstruction, tags.meta, tags.contentSeparator],
		color: "var(--semantic-color-text-secondary)",
	},
	{ tag: tags.quote, color: "var(--semantic-color-text-secondary)" },
]);
