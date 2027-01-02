// The Markdown editor in the File pane: the file's text in CodeMirror, saved to the file about a second after the
// person stops typing, and the file read again when its machine says it changed while nothing is unsaved, so a change
// made outside it (Neovim, an agent, git, sync) shows at once. A save that finds the file changed merges the two by lines (`merge.ts`) and saves the result.
// Without Use on the machine, or where the address doesn't say which machine shows the file, it is read only.

import { codeFolding, foldAll, foldEffect, toggleFold, unfoldAll, unfoldEffect } from "@codemirror/language";
import { Annotation, Compartment, EditorState, type Extension, Prec, Transaction } from "@codemirror/state";
import { drawSelection, EditorView, keymap } from "@codemirror/view";
// GitHub's tags in the preview (`<details>`, `<summary>`, `<kbd>`…): the notes are the person's own, as on GitHub.
import { githubTags } from "@earendil-works/elanor-markdown/core";
import { Markdown } from "@earendil-works/elanor-markdown/react";
import { IconButton, Text } from "@earendil-works/elanor-react";
import type { ThingId, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { Files } from "@earendil-works/pi-roam/v1/files";
import {
	CloseIcon,
	navigate,
	OpenInFullIcon,
	SearchIcon,
	type Target,
	useAction,
	useHeld,
	useLinks,
	useMessages,
	useRegistry,
} from "@earendil-works/pi-roam/v1/web";
import { FilePane, type FileViewerProps } from "@earendil-works/pi-roam/v1/web/files";
import { CommandMenu, commandsAt, runCommand } from "@earendil-works/pi-roam/v1/web/kit";
import { usePreference } from "@earendil-works/pi-roam/v1/web/preferences";
import { useSessionSide } from "@earendil-works/pi-roam/v1/web/transcript";
import { getCM, Vim, vim } from "@replit/codemirror-vim";
import {
	type KeyboardEvent as KeyPress,
	useDeferredValue,
	useEffect,
	useLayoutEffect,
	useMemo,
	useRef,
	useState,
} from "react";
import type { EditorAction, Resolved } from "./actions.ts";
import { MarkdownFile } from "./contract.ts";
import styles from "./editor.module.css";
import { type FieldView, FieldViews } from "./field-views.tsx";
import { FindBar, type Finding, findingIn } from "./find-bar.tsx";
import { foldedHeadings, foldFrom, foldPreview, previewHeadings, toggleHeading } from "./folds.ts";
import { Insertions } from "./insertions.tsx";
import { PREVIEW_COMPONENTS } from "./jira-block.tsx";
import { leaderOf, leaderStep, leaderTable, SPACE, tokenOf } from "./leader.ts";
import { LinkPicker } from "./link-picker.tsx";
import { liveBlocks } from "./live-blocks.ts";
import { pictureAt } from "./live-host.ts";
import { liveInline } from "./live-inline.ts";
import { LivePortals } from "./live-portals.tsx";
import { LIVE, LIVE_HOST, type LiveHost } from "./live-shared.ts";
import { mirrorPageStyles } from "./live-styles.ts";
import { LIVE_THEME } from "./live-theme.ts";
import { MATH } from "./math-view.ts";
import { merge3 } from "./merge.ts";
import { messages } from "./messages.ts";
import { checkboxToggled, linkAt, stampAt } from "./note-edits.ts";
import { type Heading, headingsOf, sectionMoved, withoutFrontmatter } from "./outline.ts";
import { OutlineMenu } from "./outline-menu.tsx";
import {
	FocusMode,
	FoldOnOpen,
	JustifyText,
	type KeyMode,
	LocalLeader,
	OpenIn,
	ProseChecks,
	type ProseMode,
	Typewriter,
	VimMode,
	VimRc,
	ZenWhere,
} from "./preferences.ts";
import { frontmatterOf } from "./properties.ts";
import { PropertiesTable } from "./properties-table.tsx";
import { PROPERTIES, PROPERTY_WORDS } from "./properties-view.ts";
import { type ProseTitles, proseChecks } from "./prose-view.ts";
import type { TableHere } from "./tables.ts";
import { TableBar, WordsBar } from "./toolbars.tsx";
import { type Edit, isInCode } from "./typing.ts";
import { applyVimrc, optionsExtension, runIn } from "./vim-setup.ts";
import { NO_OPTIONS, readVimrc } from "./vimrc.ts";
import { type Where, whereIn } from "./where.ts";
import { apply, selectedIn, tableIn, WRITING } from "./writing.ts";
import { countsOf, FOCUS, TYPEWRITER } from "./writing-modes.ts";
import { zenEditor } from "./zen.tsx";

/** How long the text stays unchanged before it is saved, in milliseconds. */
const SAVE_AFTER = 800;

/**
 * How often the file is read again while nothing is unsaved, in milliseconds: only in case its machine's watch of it
 * isn't there or failed (the followed stamp says a change at once).
 */
const READ_EVERY = 30_000;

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
	| { readonly kind: "readOnly"; readonly why: "access" | "where" }
	| { readonly kind: "said"; readonly text: string };

/** Marks a change that came from the file, not from the person: it starts no save. */
const FromFile = Annotation.define<boolean>();

/** The file's text and stamp as last read or written. */
type Base = { text: string; stamp: string };

/** The editor (see the file's head). */
export function MarkdownEditor({ file, onStatus }: FileViewerProps) {
	const { t } = useMessages(messages);
	const own = useAction();
	const [keyMode] = usePreference(VimMode);
	const [vimrcText] = usePreference(VimRc);
	const [localLeader] = usePreference(LocalLeader);
	const [foldLevel] = usePreference(FoldOnOpen);
	const [justify] = usePreference(JustifyText);
	const [typewriterSet] = usePreference(Typewriter);
	const [focusSet] = usePreference(FocusMode);
	const [zenWhere] = usePreference(ZenWhere);
	const [openIn] = usePreference(OpenIn);
	// The writing modes: the person's settings, which `:typewriter` and `:focus` switch for this note, and zen mode,
	// which turns both on while it lasts.
	const [typewriterOn, setTypewriterOn] = useState(typewriterSet === "on");
	const [focusOn, setFocusOn] = useState(focusSet === "on");
	useEffect(() => setTypewriterOn(typewriterSet === "on"), [typewriterSet]);
	useEffect(() => setFocusOn(focusSet === "on"), [focusSet]);
	const [zen, setZen] = useState(false);
	const zenUndo = useRef<
		{ readonly zoomed: boolean; readonly sidebar: boolean; readonly screen: boolean } | undefined
	>(undefined);
	const modesNow = useRef<Extension>([]);
	const [selectedWords, setSelectedWords] = useState(0);
	const foldLevelNow = useRef(foldLevel);
	foldLevelNow.current = foldLevel;
	const [proseMode] = usePreference(ProseChecks);
	// The marks' hover titles, made again only when their words change (a new one would draw the marks again).
	const [filler, passive, doubled, cliche] = [
		t("proseFiller"),
		t("prosePassive"),
		t("proseDoubled"),
		t("proseCliche"),
	];
	const proseTitles = useMemo<ProseTitles>(
		() => ({ filler, passive, doubled, cliche }),
		[filler, passive, doubled, cliche],
	);
	// Set once the editor is made (below), and at each change.
	const proseNow = useRef<Extension>([]);
	// The vimrc and the leader go to Vim's tables (the page's, shared by every editor) once per change, while Vim mode is on.
	const vimrc = useMemo(
		() => (keyMode === "vim" ? applyVimrc(vimrcText, localLeader) : undefined),
		[keyMode, vimrcText, localLeader],
	);
	const options = vimrc?.options ?? NO_OPTIONS;
	const keyModeNow = useRef(keyMode);
	const optionsNow = useRef(options);
	const menu = useRegistry(CommandMenu);
	const side = useSessionSide();
	const links = useLinks();
	const outlineBox = useRef<HTMLSpanElement>(null);
	const root = useRef<HTMLDivElement>(null);
	// Where the file is, once, read off its download address: `undefined` while asked, `null` where it can't be told.
	const [where, setWhere] = useState<Where | null | undefined>(undefined);
	useEffect(() => {
		void own
			.overlap((ctx) => file.url("once", ctx))
			.then((url) => {
				setWhere(url.kind === "done" ? (whereIn(url.value, file.path) ?? null) : null);
			});
	}, [own, file]);
	const hold = useHeld(MarkdownFile, where ? { ...where, path: file.path } : undefined, STAMP_READ);
	const held = hold.kind === "ready" ? hold.held : undefined;
	const action = useAction(held);
	const [text, setText] = useState<{ readonly text: string; readonly writable: boolean } | undefined>(undefined);
	// Live's side of the page (`live-shared.ts`): a picture the note names, read off its machine, and a link pressed,
	// followed as `gd` follows it. A picture is found as Obsidian finds it (`locate`: beside the note, from the vault's
	// root, else the one file of that name in the vault), once per name; until it is found its text shows.
	const whereNow = useRef(where);
	whereNow.current = where;
	const filePath = useRef(file.path);
	filePath.current = file.path;
	const followNow = useRef<(link: string | undefined) => void>(() => {});
	const files = useHeld(Files, where ?? undefined, []);
	const filesNow = files.kind === "ready" ? files.held.plain : undefined;
	const [pictures, setPictures] = useState<ReadonlyMap<string, string | null>>(() => new Map());
	const askedPictures = useRef(new Set<string>());
	const findPicture = useRef<(path: string) => void>(() => {});
	findPicture.current = (path) => {
		const named = pictureAt(filePath.current, path);
		if (filesNow === undefined || named?.kind !== "file" || askedPictures.current.has(path)) return;
		askedPictures.current.add(path);
		void action
			.overlap(async (ctx) => {
				// Found as Obsidian finds it where the machine may be asked (Use); else where the note names it.
				const located = canLocate && held !== undefined ? await held.plain.locate({ link: path }, ctx) : undefined;
				const at = located?.kind === "found" ? located.path : named.path;
				// A day: a picture drawn again (revealed, then drawn) fetches its address again.
				return (await filesNow.download({ path: at, lasts: "day" }, ctx)).url;
			})
			.then((signed) => {
				setPictures((was) => new Map(was).set(path, signed.kind === "done" ? signed.value : null));
			});
	};
	const canLocate = held !== undefined && text?.writable === true;
	const host = useMemo<LiveHost>(
		() => ({
			pictureUrl: (path) => {
				const named = pictureAt(filePath.current, path);
				if (named === undefined) return undefined;
				if (named.kind === "web") return named.url;
				const signed = pictures.get(path);
				if (signed === undefined) queueMicrotask(() => findPicture.current(path));
				return signed ?? undefined;
			},
			follow: (link) => followNow.current(link),
		}),
		[pictures],
	);
	const [status, setStatus] = useState<Status>({ kind: "saved" });
	const parent = useRef<HTMLDivElement>(null);
	const box = useRef<HTMLDivElement>(null);
	const [made, setMade] = useState<EditorView | undefined>(undefined);
	const [shown, setShown] = useState<Shown | undefined>(undefined);
	const view = useRef<EditorView | undefined>(undefined);
	const hadFocus = useRef(false);
	const base = useRef<Base | undefined>(undefined);
	const busy = useRef(false);
	const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
	// A change of the file was told while a read or a save was under way: look again once it is done.
	const rereadAgain = useRef(false);
	const preview = useRef<HTMLElement>(null);
	const [source, setSource] = useState("");
	// A note opens in the person's view (Live unless they chose Read or Write). Until a view is chosen here, a late
	// answer of the preference still moves it.
	const [fieldView, setView] = useState<FieldView>(openIn);
	const viewChosen = useRef(false);
	const setFieldView = (to: FieldView | ((was: FieldView) => FieldView)) => {
		viewChosen.current = true;
		setView(to);
	};
	useEffect(() => {
		if (!viewChosen.current) setView(openIn);
	}, [openIn]);
	// The view with the text `i` goes to from Read: the last of Live and Write shown, at first Live unless the note
	// opens in Write.
	const textView = useRef<"live" | "write">(openIn === "write" ? "write" : "live");
	if (fieldView === "live" || fieldView === "write") textView.current = fieldView;
	const [folded, setFolded] = useState<readonly number[]>(NONE_FOLDED);
	const [notes, setNotes] = useState<readonly string[] | undefined>(undefined);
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
				// A change told while it saved: looked at once the base is the saved text's (after this callback).
				if (rereadAgain.current) queueMicrotask(() => reread.current());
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

	// While nothing is unsaved, the file read again: a change made outside shows. Unsaved edits are left to the save,
	// which merges.
	const reread = useRef<() => void>(() => {});
	reread.current = () => {
		const editor = view.current;
		const from = base.current;
		if (editor === undefined || from === undefined || held === undefined) return;
		if (busy.current) {
			// A read or a save under way: once it is done, look again (a save's own stamp makes that a no-op).
			rereadAgain.current = true;
			return;
		}
		rereadAgain.current = false;
		if (editor.state.doc.toString() !== from.text) return;
		busy.current = true;
		void action
			.overlap((ctx) => held.plain.read({}, ctx))
			.then((read) => {
				busy.current = false;
				if (read.kind === "done" && read.value.stamp !== base.current?.stamp) {
					// Typed while it was read: the base stays, so the next save finds the change and merges.
					if (editor.state.doc.toString() === base.current?.text) {
						base.current = { text: read.value.text, stamp: read.value.stamp };
						replaceText(editor, read.value.text);
						setStatus({ kind: "outside" });
					}
				}
				if (rereadAgain.current) reread.current();
			});
	};
	// The file's stamp as its machine sees it: a new one (not the one read or saved last) reads the file again.
	const stampNow = held?.data.stamp;
	useEffect(() => {
		if (made === undefined || stampNow === undefined || stampNow === "" || stampNow === base.current?.stamp) return;
		reread.current();
	}, [stampNow, made]);
	// In case the watch isn't there: read again now and then, and when the page shows again.
	useEffect(() => {
		const every = setInterval(() => {
			if (document.visibilityState === "visible") reread.current();
		}, READ_EVERY);
		const shown = () => {
			if (document.visibilityState === "visible") reread.current();
		};
		document.addEventListener("visibilitychange", shown);
		return () => {
			clearInterval(every);
			document.removeEventListener("visibilitychange", shown);
		};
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
		// The page's style sheets in the shadow root too: Live's blocks are drawn by the preview's components.
		const stopMirror = mirrorPageStyles(shadow);
		const holder = element.ownerDocument.createElement("div");
		shadow.append(holder);
		const editor = new EditorView({
			parent: holder,
			root: shadow,
			state: EditorState.create({
				doc: text.text,
				// The cursor starts below the frontmatter: there its properties show as a table, not as YAML.
				selection: { anchor: frontmatterOf(text.text)?.body ?? 0 },
				extensions: [
					EditorState.lineSeparator.of("\n"),
					// Vim first and highest: in Normal mode its keys come before the typing help's.
					KEYS.of(keysFor(keyModeNow.current)),
					OPTIONS.of(optionsExtension(optionsNow.current)),
					MODES.of(modesNow.current),
					FOLDING,
					LIVE_VIEW.of(liveFor(fieldViewNow.current, host)),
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
					MATH,
					PROSE.of(proseNow.current),
					PROPERTIES,
					PROPERTY_WORDS.of({
						editYaml: t("propertyEditYaml"),
						addItem: t("propertyAdd"),
						removeItem: (item) => t("propertyRemove", item),
					}),
					// Without Vim, Esc leaves the text for Read, where the note's leader takes keys; last, after the
					// typing help's popups, which close on it first.
					Prec.low(
						keymap.of([
							{
								key: "Escape",
								run: () => {
									if (keyModeNow.current === "vim") return false;
									setFieldView("read");
									return true;
								},
							},
						]),
					),
					EditorView.updateListener.of((update) => {
						if (update.docChanged || update.selectionSet || update.focusChanged || update.geometryChanged)
							update.view.requestMeasure({
								key: box,
								read: (each) => (box.current === null ? undefined : shownIn(each, box.current)),
								write: (next) => setShown(next),
							});
						if (update.selectionSet) {
							const { from, to } = update.state.selection.main;
							const selected = from === to ? 0 : countsOf(update.state.sliceDoc(from, to)).words;
							setSelectedWords((was) => (was === selected ? was : selected));
						}
						const refolded = update.transactions.some((each) =>
							each.effects.some((effect) => effect.is(foldEffect) || effect.is(unfoldEffect)),
						);
						if (refolded || update.docChanged) {
							const now = foldedHeadings(update.state, headingsOf(update.state.doc.toString()));
							setFolded((was) => (was.join() === now.join() ? was : now));
						}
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
		MODE_ACTIONS.set(editor, (action) => runner.current({ kind: "editor", action }));
		runIn(editor, (resolved) => runner.current(resolved));
		// Fold on open: the headings of the person's level and deeper start folded, in the text and the preview.
		if (foldLevelNow.current !== "off") foldFrom(editor, Number(foldLevelNow.current));
		setMade(editor);
		setSource(text.text);
		onStatus({ kind: "shown" });
		// A text read again makes the editor anew: the focus the old one had goes on in this one, not to the page.
		if (hadFocus.current) {
			hadFocus.current = false;
			requestAnimationFrame(() => {
				if (document.activeElement === document.body || document.activeElement === null) editor.focus();
			});
		}
		return () => {
			hadFocus.current = editor.hasFocus;
			view.current = undefined;
			setMade(undefined);
			editor.destroy();
			holder.remove();
			stopMirror();
		};
	}, [text]);

	// Live's drawing follows the view: on in Live, off in the others (the text shows as written in Write and Both).
	useEffect(() => {
		made?.dispatch({ effects: LIVE_VIEW.reconfigure(liveFor(fieldView, host)) });
	}, [made, fieldView, host]);

	// The key mode and the vimrc's options follow the person's preferences, in every open editor at once.
	useEffect(() => {
		keyModeNow.current = keyMode;
		made?.dispatch({ effects: KEYS.reconfigure(keysFor(keyMode)) });
	}, [made, keyMode]);
	useEffect(() => {
		optionsNow.current = options;
		made?.dispatch({ effects: OPTIONS.reconfigure(optionsExtension(options)) });
	}, [made, options]);
	// The prose checks too, turned on and off live.
	useEffect(() => {
		proseNow.current = proseFor(proseMode, proseTitles);
		made?.dispatch({ effects: PROSE.reconfigure(proseNow.current) });
	}, [made, proseMode, proseTitles]);

	// What an ex command of the vimrc runs in this editor: an action of its own, or Pi Roam's command.
	const runner = useRef<(resolved: Resolved) => void>(() => {});
	runner.current = (resolved) => {
		const editor = view.current;
		if (editor === undefined) return;
		if (resolved.kind === "none") {
			setStatus({ kind: "said", text: resolved.why });
			requestAnimationFrame(() => editor.focus());
		} else if (resolved.kind === "editor") {
			act(resolved.action, editor);
			// Vim's ex prompt closing leaves the focus nowhere: the page's keys would then take the next ones.
			if (STAYS.has(resolved.action)) requestAnimationFrame(() => editor.focus());
		} else {
			if (!runPi(resolved.commands)) setStatus({ kind: "said", text: t("noCommand", resolved.commands.join(", ")) });
		}
	};
	// Runs the first of Pi Roam's `commands` that applies where the focus is; whether one did.
	const runPi = (commands: readonly string[]): boolean => {
		const handled = commandsAt(document.activeElement);
		const match = commands
			.map((id) => handled.find((each) => each.command === id))
			.find((each) => each !== undefined);
		if (match !== undefined) runCommand(match.command, () => match.handler.run(undefined), menu);
		return match !== undefined;
	};
	// Zen mode: the note alone (its pane zoomed, the sidebar hidden, the bar away, or the whole screen), with typewriter
	// and focus on. Leaving puts back what it changed.
	const enterZen = () => {
		if (zenWhere === "screen" && root.current?.requestFullscreen !== undefined) {
			zenUndo.current = { zoomed: false, sidebar: false, screen: true };
			void root.current
				.requestFullscreen()
				// Esc is Vim's while the screen is the note's: holding it leaves full screen, as browsers do.
				.then(() =>
					(navigator as { keyboard?: { lock?: (keys: string[]) => Promise<void> } }).keyboard?.lock?.(["Escape"]),
				)
				.catch(() => {});
		} else {
			// The focus in the note first: the pane zoomed is the focused one (the chat's, when the keys came from there),
			// and the page learns which pane has the focus a moment after it moves.
			const focused = root.current?.contains(document.activeElement) === true;
			view.current?.focus();
			zenUndo.current = { zoomed: false, sidebar: false, screen: false };
			const quiet = () => {
				if (zenUndo.current?.screen !== false) return;
				zenUndo.current = {
					zoomed: runPi(["pi.layout.zoom"]),
					sidebar: runPi(["pi.coding.hide-sidebar"]),
					screen: false,
				};
			};
			if (focused) quiet();
			else setTimeout(quiet, 80);
		}
		setZen(true);
		requestAnimationFrame(() => view.current?.focus());
	};
	const leaveZen = () => {
		const undo = zenUndo.current;
		zenUndo.current = undefined;
		setZen(false);
		if (undo?.screen === true && document.fullscreenElement !== null) void document.exitFullscreen().catch(() => {});
		if (undo?.zoomed === true) runPi(["pi.layout.zoom"]);
		if (undo?.sidebar === true) runPi(["pi.coding.show-sidebar"]);
		requestAnimationFrame(() => view.current?.focus());
	};
	// Zen mode's command, for the whole page (`zen.tsx`): it reaches this note while it shows, the focus here or last
	// used of those showing.
	useEffect(() => {
		const element = root.current;
		if (element === null) return;
		const zenOf = zenEditor(
			element,
			() => runner.current({ kind: "editor", action: "zen" }),
			() => zenUndo.current !== undefined,
		);
		element.addEventListener("focusin", zenOf.use);
		return () => {
			element.removeEventListener("focusin", zenOf.use);
			zenOf.forget();
		};
	}, []);
	// Full screen left by the browser's own way (Esc held): zen mode ends with it.
	useEffect(() => {
		const left = () => {
			if (document.fullscreenElement === null && zenUndo.current?.screen === true) {
				zenUndo.current = undefined;
				setZen(false);
			}
		};
		document.addEventListener("fullscreenchange", left);
		return () => document.removeEventListener("fullscreenchange", left);
	}, []);
	// The modes in the text follow the switches.
	useEffect(() => {
		const modes = [typewriterOn || zen ? TYPEWRITER : [], focusOn || zen ? FOCUS : []];
		modesNow.current = modes;
		made?.dispatch({ effects: MODES.reconfigure(modes) });
	}, [made, typewriterOn, focusOn, zen]);
	const act = (action: EditorAction, editor: EditorView) => {
		const { state } = editor;
		const line = state.doc.lineAt(state.selection.main.head);
		switch (action) {
			case "save":
				return schedule(0);
			case "checkbox": {
				if (state.readOnly) return;
				const toggled = checkboxToggled(line.text);
				const head = Math.min(
					line.from + toggled.length,
					state.selection.main.head + (toggled.length - line.length),
				);
				return editor.dispatch({
					changes: { from: line.from, to: line.to, insert: toggled },
					selection: { anchor: Math.max(line.from, head) },
				});
			}
			case "followLink":
				return follow(linkAt(line.text, state.selection.main.head - line.from));
			case "outline":
				return outlineBox.current?.querySelector("button")?.click();
			case "find":
				return setFinding(findingIn(editor));
			// As Obsidian's: its source mode is Write, its live preview Live, its reading view Read.
			case "toggleSource":
				return setFieldView((was) => (was === "write" ? "live" : "write"));
			case "togglePreview":
				return setFieldView((was) => (was === "read" ? "live" : "read"));
			case "viewLive":
				return setFieldView("live");
			case "viewRead":
				return setFieldView("read");
			case "viewWrite":
				return setFieldView("write");
			case "viewBoth":
				return setFieldView("both");
			case "foldToggle":
				return void toggleFold(editor);
			case "foldAll":
				return void foldAll(editor);
			case "unfoldAll":
				return void unfoldAll(editor);
			case "timestamp": {
				if (state.readOnly) return;
				// Templater's timestamp: a heading of the time, and the caret under it.
				const heading = `## ${stampAt(new Date(), true)}\n\n`;
				const at = line.text.trim() === "" ? line.from : line.to;
				const insert = line.text.trim() === "" ? heading : `\n\n${heading}`;
				return editor.dispatch({
					changes: { from: at, to: at, insert },
					selection: { anchor: at + insert.length },
				});
			}
			case "date": {
				if (state.readOnly) return;
				const date = stampAt(new Date(), false);
				const { from, to } = state.selection.main;
				return editor.dispatch({ changes: { from, to, insert: date }, selection: { anchor: from + date.length } });
			}
			case "back":
				return history.back();
			case "forward":
				return history.forward();
			case "zen":
				return zen ? leaveZen() : enterZen();
			case "typewriter":
				return setTypewriterOn((was) => !was);
			case "focus":
				return setFocusOn((was) => !was);
		}
	};
	// A link followed: a web address in a new tab; a note in the File pane, found as Obsidian finds it.
	const follow = (link: string | undefined) => {
		if (link === undefined) {
			setStatus({ kind: "said", text: t("noLink") });
			return;
		}
		// A link to a place or thing of a Pi (`/at/w/<id>`, here or written with any host): opened here.
		const pi = targetOf(/^[a-z][a-z0-9+.-]*:/i.test(link) ? new URL(link).pathname : link);
		if (pi !== undefined) {
			links.open(pi);
			return;
		}
		if (/^[a-z][a-z0-9+.-]*:/i.test(link)) {
			// A link to this Pi (a session, a place, a thing) opens here; any other in a new tab.
			const url = new URL(link);
			if (url.origin === window.location.origin) navigate(`${url.pathname}${url.search}`);
			else window.open(link, "_blank", "noopener");
			return;
		}
		if (held === undefined || !where) return;
		void action
			.overlap((ctx) => held.plain.locate({ link }, ctx))
			.then((found) => {
				if (found.kind !== "done" || found.value.kind !== "found")
					setStatus({ kind: "said", text: t("linkMissing", link) });
				else if (side === undefined) setStatus({ kind: "said", text: t("linkElsewhere", found.value.path) });
				else side.open(FilePane, { machine: where.machine, path: found.value.path });
			});
	};

	followNow.current = follow;

	// Unsaved text is saved when the pane goes.
	useEffect(
		() => () => {
			clearTimeout(timer.current);
			save.current();
		},
		[],
	);

	// The vault's notes, read once the first time `[[` asks for them.
	const wantsNotes = shown?.help.kind === "links";
	useEffect(() => {
		if (!wantsNotes || notes !== undefined || held === undefined) return;
		void action
			.overlap((ctx) => held.plain.notes({}, ctx))
			.then((read) => {
				setNotes(read.kind === "done" ? read.value.notes : []);
			});
	}, [wantsNotes, notes, held, action]);

	// The preview, the outline and moving sections: over the text as typed, a step behind while typing goes on.
	const shownText = useDeferredValue(source);
	const headings = useMemo(() => headingsOf(shownText), [shownText]);
	const counts = useMemo(() => countsOf(shownText), [shownText]);
	const read = useMemo(() => withoutFrontmatter(shownText), [shownText]);
	const look = (to: FieldView) => {
		setFieldView(to);
		if (to === "read") setFinding(null);
	};
	// A note opened takes the focus once its text is in, so j/k scroll it at once, unless the focus is where someone types
	// (the composer, a field): opened from the Files pane, a file chip or the Vault, a press left it on that control.
	const loaded = text !== undefined;
	useEffect(() => {
		if (!loaded) return;
		const at = document.activeElement;
		if (at instanceof HTMLElement && at.closest(TYPING) !== null && !root.current?.contains(at)) return;
		requestAnimationFrame(() => {
			if (root.current?.contains(document.activeElement)) return;
			if (fieldViewNow.current === "read") preview.current?.focus({ preventScroll: true });
			else view.current?.focus();
		});
	}, [loaded]);
	// The focus follows the view: the preview in Read (so its keys stay here, not the page's), else the text.
	const shownView = useRef(fieldView);
	useEffect(() => {
		if (shownView.current === fieldView) return;
		shownView.current = fieldView;
		requestAnimationFrame(() => (fieldView === "read" ? preview.current?.focus() : made?.focus()));
	}, [fieldView, made]);
	// Focus given to the pane around the editor (a pane move, Ctrl+Space h/l, a press on its empty space) goes on into
	// the text, or the preview in Read: a key pressed next is the editor's, not the page's.
	useEffect(() => {
		const into = (event: FocusEvent) => {
			const at = event.target;
			const own = root.current;
			if (!(at instanceof HTMLElement) || own === null || own.contains(at) || !at.contains(own)) return;
			if (!at.matches("[data-pane-body]")) return;
			// After the focus move that gave it: whoever moved it sees it land, then it goes on.
			queueMicrotask(() => {
				if (document.activeElement !== at) return;
				if (fieldViewNow.current === "read") preview.current?.focus({ preventScroll: true });
				else view.current?.focus();
			});
		};
		document.addEventListener("focusin", into);
		return () => document.removeEventListener("focusin", into);
	}, []);
	const fieldViewNow = useRef(fieldView);
	fieldViewNow.current = fieldView;

	// The preview says it is a text field (read only): the page's keys, and the Vim plugin's, then leave its own alone.
	useLayoutEffect(() => {
		preview.current?.setAttribute("role", "textbox");
		preview.current?.setAttribute("aria-readonly", "true");
		preview.current?.setAttribute("aria-multiline", "true");
	}, []);
	// The preview shows the editor's folds, after each drawing of it.
	useLayoutEffect(() => {
		if (preview.current !== null && fieldView !== "write" && fieldView !== "live")
			foldPreview(preview.current, folded);
	});
	// A heading pressed in the preview folds or unfolds its section, in both.
	const foldFromPreview = (target: EventTarget) => {
		if (!(target instanceof Element) || preview.current === null || made === undefined) return;
		const heading = target.closest("h1, h2, h3, h4, h5, h6");
		const index = heading === null ? -1 : previewHeadings(preview.current).indexOf(heading as HTMLElement);
		const named = headingsOf(made.state.doc.toString())[index];
		if (named !== undefined) toggleHeading(made, named);
	};
	// Keys in Read: j and k scroll, Ctrl+d and Ctrl+u by half a page, gg and G to the ends; i goes to the text (Esc never:
	// it leaves, as in Vim, and Read is where it leaves to);
	// the leader (the Local leader setting) starts one of the note's chords (`leader.ts`), its next keys shown meanwhile.
	const pending = useRef("");
	const { leader, leaderTableNow } = useMemo(() => {
		const read = readVimrc(vimrcText);
		const leader = leaderOf(read, localLeader);
		return { leader, leaderTableNow: leaderTable(read, leader) };
	}, [vimrcText, localLeader]);
	const [leaderKeys, setLeaderKeys] = useState<readonly string[] | null>(null);
	const leaderNow = useRef<readonly string[] | null>(null);
	const setLeader = (keys: readonly string[] | null) => {
		leaderNow.current = keys;
		setLeaderKeys(keys);
	};
	const readKeys = (event: KeyPress<HTMLElement>) => {
		if (event.metaKey || event.altKey) return;
		const pressed = leaderNow.current;
		if (pressed !== null) {
			event.preventDefault();
			event.stopPropagation();
			const token = event.key === "Escape" ? undefined : tokenOf(event.key, event.ctrlKey);
			if (token === undefined) return setLeader(null);
			const keys = [...pressed, token];
			const step = leaderStep(leaderTableNow, keys);
			if (step.kind === "more") return setLeader(keys);
			setLeader(null);
			if (step.kind === "run") runner.current(step.entry.resolved);
			return;
		}
		const scroller = scrollerOf(event.currentTarget);
		const by = (top: number) => scroller.scrollBy({ top, behavior: "auto" });
		const half = scroller.clientHeight / 2;
		const key = `${event.ctrlKey ? "C-" : ""}${event.key}`;
		const sequence = pending.current + key;
		pending.current = "";
		const handled = (() => {
			if (tokenOf(event.key, event.ctrlKey) === leader) setLeader([]);
			else if (key === "j" || key === "ArrowDown") by(48);
			else if (key === "k" || key === "ArrowUp") by(-48);
			else if (key === "C-d" || key === "PageDown") by(half);
			else if (key === "C-u" || key === "PageUp") by(-half);
			else if (key === "G" || key === "End") scroller.scrollTo({ top: scroller.scrollHeight });
			else if (sequence === "gg" || key === "Home") scroller.scrollTo({ top: 0 });
			else if (key === "i") look(textView.current);
			else if (key === "g") pending.current = sequence;
			else return false;
			return true;
		})();
		if (handled) {
			event.preventDefault();
			event.stopPropagation();
		}
	};
	const leaderShown = leaderKeys === null ? undefined : leaderStep(leaderTableNow, leaderKeys);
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
			case "said":
				return status.text;
		}
	};

	return (
		// `data-keys-own`: page plugins that take keys (the Vim plugin) leave every key here to the editor, but their
		// Leader chord that works everywhere (Ctrl+Space).
		<div className={styles.editor} data-keys-own="" data-markdown-editor="" data-zen={zen || undefined} ref={root}>
			{zen && (
				<IconButton aria-label={t("zenLeave")} className={styles.zenLeave} onClick={leaveZen} title={t("zenLeave")}>
					<CloseIcon />
				</IconButton>
			)}
			<div className={styles.bar} data-markdown-status={status.kind}>
				<Text className={styles.status}>{say(status)}</Text>
				<Text className={styles.counts} data-markdown-counts="">
					{selectedWords > 0 ? t("selectedWords", selectedWords, counts.words) : t("words", counts.words)}
					{counts.minutes > 0 && ` · ${t("minutes", counts.minutes)}`}
				</Text>
				<IconButton aria-label={t("zen")} onClick={enterZen} title={t("zenButton")}>
					<OpenInFullIcon />
				</IconButton>
				<span className={styles.outline} ref={outlineBox}>
					<OutlineMenu headings={headings} onGo={go} {...(writable && { onMove: move })} />
				</span>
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
								{shown.help.kind === "links" && where && (
									<LinkPicker
										notes={notes}
										onChoose={(link) => {
											const { from } = shown.help as { readonly from: number };
											const { head } = made.state.selection.main;
											const end = made.state.sliceDoc(head, head + 2) === "]]" ? head + 2 : head;
											setShown(undefined);
											made.dispatch({
												changes: { from, to: end, insert: link },
												selection: { anchor: from + link.length },
												userEvent: "input",
											});
										}}
										onClose={() => setShown(undefined)}
										view={made}
										words={shown.help.words}
										workspace={where.workspace}
									/>
								)}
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
				<article
					aria-label={t("preview")}
					className={styles.preview}
					data-justify={justify}
					hidden={fieldView === "write" || fieldView === "live"}
					onBlur={() => setLeader(null)}
					onClick={(event) => foldFromPreview(event.target)}
					onKeyDown={readKeys}
					ref={preview}
					// biome-ignore lint/a11y/noNoninteractiveTabindex: in Read the preview holds the focus, and its keys
					tabIndex={0}
				>
					<PropertiesTable markdown={shownText} />
					<Markdown allowedTags={githubTags} components={PREVIEW_COMPONENTS} text={read} />
				</article>
			</div>
			{/* Live's drawn blocks, portalled into the text: here, outside the elements that take presses and keys, as
			React's events go up its tree, not the page's. */}
			<LivePortals view={made} />
			{leaderShown?.kind === "more" && (
				<div aria-live="polite" className={styles.leader} data-markdown-leader="">
					<span className={styles.leaderKeys}>
						{[leader === SPACE ? "Space" : leader, ...(leaderKeys ?? [])].join(" ")}
					</span>
					<ul>
						{leaderShown.next.map(({ key, label }) => (
							<li key={key}>
								<kbd>{key}</kbd> {label}
							</li>
						))}
					</ul>
				</div>
			)}
		</div>
	);
}

/**
 * The place or thing an arrival address of this Pi names (`/at/w/<workspace>`, `/at/w/<workspace>/t/<thing>`: what
 * `useLinks().href` gives the picker's links), opened as the page's own links open; `undefined` for another address.
 */
function targetOf(path: string): Target | undefined {
	const [at, w, workspace, kind, id] = path.split("/").filter((each) => each !== "");
	if (at !== "at" || w !== "w" || workspace === undefined) return undefined;
	if (kind === undefined) return { kind: "workspace", workspace: workspace as WorkspaceId };
	if (kind === "t" && id !== undefined)
		return { kind: "thing", workspace: workspace as WorkspaceId, thing: id as ThingId };
	return undefined;
}

/** No heading folded. */
const NONE_FOLDED: readonly number[] = [];

/** The element that scrolls `element`: the nearest one above it that scrolls, else the page. */
function scrollerOf(element: HTMLElement): HTMLElement {
	for (let at = element.parentElement; at !== null; at = at.parentElement) {
		const { overflowY } = getComputedStyle(at);
		if ((overflowY === "auto" || overflowY === "scroll") && at.scrollHeight > at.clientHeight) return at;
	}
	return document.scrollingElement as HTMLElement;
}

/** Where someone types: a note opening leaves the focus there. */
const TYPING = 'input, textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]';

/** What `useHeld` reads of a file: its stamp, followed. */
const STAMP_READ = ["stamp"] as const;

/** Whether the editor may change the text. */
const WRITABLE = new Compartment();

/** How the editor takes keys: Vim's or none of its own. */
const KEYS = new Compartment();

/** The editor's actions after which the focus goes back to the text (the others open something that takes it). */
const STAYS: ReadonlySet<EditorAction> = new Set([
	"save",
	"checkbox",
	"foldToggle",
	"foldAll",
	"unfoldAll",
	"timestamp",
	"date",
	"toggleSource",
	"viewWrite",
	"viewLive",
	"viewBoth",
]);

/** Live's drawing of the text (`live-shared.ts`), while the view is Live. */
const LIVE_VIEW = new Compartment();

/** Live's extensions for view `view`, with the page's side `host`; none outside Live. */
function liveFor(view: FieldView, host: LiveHost): Extension {
	return view === "live"
		? [LIVE_THEME, liveInline, liveBlocks, LIVE_HOST.of(host), EditorView.editorAttributes.of({ class: LIVE.root })]
		: [];
}

/** The vimrc's options: line numbers, the caret's line, the room kept around the caret. */
const OPTIONS = new Compartment();

/** The writing modes in the text: typewriter and focus. */
const MODES = new Compartment();

/** What runs an editor action in each open editor: `:zen`, `:typewriter` and `:focus` reach theirs through this. */
const MODE_ACTIONS = new WeakMap<EditorView, (action: EditorAction) => void>();

// `:zen`, `:typewriter` and `:focus`: the writing modes, switched from Vim's command line.
for (const name of ["zen", "typewriter", "focus"] as const)
	Vim.defineEx(name, name, (cm: { readonly cm6?: EditorView }) => {
		if (cm.cm6 !== undefined) MODE_ACTIONS.get(cm.cm6)?.(name);
	});
/** The prose checks, while the person has them on. */
const PROSE = new Compartment();

function proseFor(mode: ProseMode, titles: ProseTitles): Extension {
	return mode === "on" ? proseChecks(titles) : [];
}

/** Folding by headings and blocks (Markdown's own folds), for Vim's `za`, `zM` and `zR` and the vimrc's fold actions. */
const FOLDING: Extension = [
	codeFolding({ placeholderText: "…" }),
	EditorView.theme({
		".cm-foldPlaceholder": {
			backgroundColor: "var(--semantic-color-background-fill-secondary)",
			border: "none",
			color: "var(--semantic-color-text-secondary)",
			padding: "0 6px",
			margin: "0 4px",
			borderRadius: "4px",
		},
	}),
];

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
	// Vim hides the browser's selection and draws its own on CodeMirror's selection layer: that layer comes with it.
	return mode === "vim" ? [Prec.highest(vim({ status: true })), drawSelection(), VIM_LOOK] : [];
}

/** Vim's selection (Visual mode) and its block cursor, in the page's colours (the person's theme): over Vim's own. */
const VIM_LOOK = Prec.highest(
	EditorView.theme({
		".cm-selectionBackground, &.cm-focused > .cm-scroller > .cm-selectionLayer .cm-selectionBackground": {
			backgroundColor: "color-mix(in srgb, var(--semantic-color-text-link, #1f62d0) 28%, transparent)",
		},
		".cm-fat-cursor": {
			background: "var(--semantic-color-text-primary) !important",
			color: "var(--semantic-color-background-canvas) !important",
		},
		"&:not(.cm-focused) .cm-fat-cursor": {
			background: "none !important",
			outline: "solid 1px var(--semantic-color-text-secondary) !important",
			color: "transparent !important",
		},
	}),
);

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

/** What is typed after `[[`, up to the caret. */
const LINKED = /\[\[([^[\]\n]*)$/;

/** What `/` on a line of its own typed so far. */
const INSERTED = /^\/([\p{L}\p{N} ]*)$/u;

/** The room a toolbar needs above its text, and a menu below or above the caret. */
const BAR_ROOM = 120;
const MENU_ROOM = 320;

/** What helps where the caret is: the `/` menu, a table's toolbar, or the selected words'. `at`: where it shows. */
type Help = { readonly at: number } & (
	| { readonly kind: "links"; readonly from: number; readonly words: string }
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
		const linked = LINKED.exec(before);
		if (linked !== null && !isInCode(selectedIn(state))) {
			const start = line.from + linked.index;
			return { kind: "links", at: start, from: start, words: linked[1] ?? "" };
		}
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
	// In Vim's Normal mode only a table's toolbar shows: the others are for typing.
	const found = view.hasFocus ? helpIn(view.state) : undefined;
	const help = found?.kind === "table" || isTyping(view) ? found : undefined;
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
