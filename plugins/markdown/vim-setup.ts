// A vimrc applied: its maps, unmaps and ex commands go to Vim's own tables (one for the page: every editor shares them),
// its options to each editor as extensions, and its clipboard option to Vim's registers. Each ex command runs in the
// editor it is typed in, through the runner that editor registered.
import { type Extension, RangeSet } from "@codemirror/state";
import { EditorView, GutterMarker, gutter, highlightActiveLine, highlightActiveLineGutter } from "@codemirror/view";
import { Vim } from "@replit/codemirror-vim";
import { type Resolved, resolve } from "./actions.ts";
import { LEADER_DEFAULTS, leaderOf } from "./leader.ts";
import { type MapMode, type Options, readVimrc, type Vimrc } from "./vimrc.ts";

/** What runs an ex command's action in one editor. */
export type Runner = (resolved: Resolved) => void;

/** Each open editor's runner. */
const RUNNERS = new WeakMap<EditorView, Runner>();

/** Makes `run` what runs ex commands typed in `view`. */
export function runIn(view: EditorView, run: Runner): void {
	RUNNERS.set(view, run);
}

/** Whether yanks and deletes go to the system clipboard too: the vimrc's `clipboard=unnamed`. */
let toClipboard = false;

/** The vimrc last applied, and what it read. */
let applied: { readonly text: string; readonly vimrc: Vimrc } | undefined;

/** Vim's context for a map's mode: none for all of them. */
function contextOf(mode: MapMode): string | undefined {
	return mode === "all" ? undefined : mode;
}

/** Applies vimrc `text` to Vim (once per text) and answers what it read. */
export function applyVimrc(text: string): Vimrc {
	if (applied?.text === text) return applied.vimrc;
	const vimrc = readVimrc(text);
	clipboardOnce();
	Vim.mapclear();
	for (const { mode, keys } of vimrc.unmaps)
		try {
			Vim.unmap(keys, contextOf(mode) as string);
		} catch {
			// Nothing mapped there: as Vim, an unmap of nothing changes nothing.
		}
	for (const { name, action } of vimrc.exmaps) {
		const resolved = resolve(action);
		Vim.defineEx(name, name, (cm: { readonly cm6?: EditorView }) => {
			if (cm.cm6 !== undefined) RUNNERS.get(cm.cm6)?.(resolved);
		});
	}
	// The note's leader chords (`leader.ts`), in Normal mode: before the vimrc's own maps, which win for the same keys.
	const leader = leaderOf(vimrc);
	// Vim takes a key that is a whole command at once, even when longer maps start with it: Space (a motion right)
	// would never wait for the chord. So a Space leader frees Space (its default, in every mode), as `unmap <Space>` does.
	if (leader === "<Space>")
		try {
			Vim.unmap("<Space>", undefined as unknown as string);
		} catch {
			// Unmapped already (the vimrc's own `unmap <Space>`).
		}
	for (const { keys, action } of LEADER_DEFAULTS) {
		const name = `md_${action}`;
		Vim.defineEx(name, name, (cm: { readonly cm6?: EditorView }) => {
			if (cm.cm6 !== undefined) RUNNERS.get(cm.cm6)?.({ kind: "editor", action });
		});
		if (!vimrc.maps.some((map) => map.keys === `${leader}${keys}`))
			Vim.map(`${leader}${keys}`, `:${name}<CR>`, "normal");
	}
	for (const { mode, keys, to, again } of vimrc.maps)
		(again ? Vim.map : Vim.noremap)(keys, to, contextOf(mode) as string);
	toClipboard = vimrc.options.clipboard;
	applied = { text, vimrc };
	return vimrc;
}

/** Whether Vim's registers were taught the clipboard option. */
let taught = false;

/** Teaches Vim's registers, once, to copy a yank or delete without a register named to the system clipboard. */
function clipboardOnce(): void {
	if (taught) return;
	taught = true;
	const controller = Vim.getRegisterController() as unknown as {
		pushText: (
			name: string | undefined,
			operator: string,
			text: string,
			linewise?: boolean,
			blockwise?: boolean,
		) => void;
	};
	const push = controller.pushText.bind(controller);
	controller.pushText = (name, operator, text, linewise, blockwise) => {
		push(name, operator, text, linewise, blockwise);
		if (toClipboard && (name === undefined || name === "" || name === '"'))
			void navigator.clipboard?.writeText(text).catch(() => {});
	};
}

/** A line number in the gutter. */
class LineNumber extends GutterMarker {
	readonly text: string;
	constructor(text: string) {
		super();
		this.text = text;
	}
	override eq(other: GutterMarker): boolean {
		return other instanceof LineNumber && other.text === this.text;
	}
	override toDOM(): Node {
		return document.createTextNode(this.text);
	}
}

/** Line numbers as `set number` and `set relativenumber` ask: the caret's line its own number, the others their distance. */
function numbers(absolute: boolean, relative: boolean): Extension {
	return gutter({
		class: "cm-lineNumbers",
		lineMarker: (view, line) => {
			const number = view.state.doc.lineAt(line.from).number;
			if (!relative) return new LineNumber(String(number));
			const caret = view.state.doc.lineAt(view.state.selection.main.head).number;
			if (number === caret) return new LineNumber(String(absolute ? number : 0));
			return new LineNumber(String(Math.abs(number - caret)));
		},
		lineMarkerChange: (update) => update.selectionSet || update.docChanged,
		initialSpacer: (view) => new LineNumber(String(view.state.doc.lines)),
		updateSpacer: (_spacer, update) => new LineNumber(String(update.state.doc.lines)),
		markers: () => RangeSet.empty,
	});
}

/** The extensions for a vimrc's `options`. */
export function optionsExtension(options: Options): Extension {
	const extensions: Extension[] = [];
	if (options.number || options.relativenumber) extensions.push(numbers(options.number, options.relativenumber));
	if (options.cursorline) extensions.push(highlightActiveLine(), highlightActiveLineGutter());
	if (options.scrolloff > 0) {
		const lines = options.scrolloff;
		extensions.push(
			EditorView.scrollMargins.of((view) => ({
				top: lines * view.defaultLineHeight,
				bottom: lines * view.defaultLineHeight,
			})),
		);
	}
	extensions.push(GUTTER_LOOK);
	return extensions;
}

/** The gutter and the caret's line, in the page's colours. */
const GUTTER_LOOK = EditorView.theme({
	".cm-gutters": {
		backgroundColor: "transparent",
		border: "none",
		color: "var(--semantic-color-text-secondary)",
	},
	".cm-lineNumbers .cm-gutterElement": { padding: "0 8px 0 0", minWidth: "2.5ch", textAlign: "right" },
	".cm-activeLine": { backgroundColor: "var(--semantic-color-background-fill-ghost-neutral-hover)" },
	".cm-activeLineGutter": { backgroundColor: "transparent", color: "var(--semantic-color-text-primary)" },
});
