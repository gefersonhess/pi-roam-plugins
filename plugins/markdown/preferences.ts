// The person's editor preferences: whether the editor takes Vim's keys. Declared here, for the server (which checks a
// value written) and the page (the row in Your settings, and the editor that reads it).
import { oneOf, str } from "@earendil-works/pi-roam/v1";
import { markdownPlugin } from "./plugin.ts";

/** How the editor takes keys: as a plain text field (`off`), or with Vim's modes and motions (`vim`). */
export type KeyMode = "off" | "vim";

/** The person's key mode, for all of their pages. Off until they turn it on. */
export const VimMode = markdownPlugin.preference<KeyMode>("vim", {
	version: 1,
	schema: oneOf("off", "vim"),
	default: "off",
});

/** The note's local leader: one of these keys, or (`vimrc`) the vimrc's `mapleader`, else Space. */
export type LocalLeader = "vimrc" | "space" | "," | "\\" | ";";

/** The person's local leader for the editor, apart from the Vim plugin's leader and other plugins' own. */
export const LocalLeader = markdownPlugin.preference<LocalLeader>("local-leader", {
	version: 1,
	schema: oneOf("vimrc", "space", ",", "\\", ";"),
	default: "vimrc",
});

/** The person's vimrc for the editor: Obsidian's Vimrc Support's lines (`vimrc.ts` reads them). Empty until set. */
export const VimRc = markdownPlugin.preference<string>("vimrc", {
	version: 1,
	schema: str({ max: 65536 }),
	default: "",
});

/** Which headings a note starts with folded, as Obsidian's Fold on open: none, or those of a level and below. */
export type FoldLevel = "off" | "2" | "3";

/** The person's fold on open, for all of their pages. Off until they turn it on. */
export const FoldOnOpen = markdownPlugin.preference<FoldLevel>("fold-on-open", {
	version: 1,
	schema: oneOf("off", "2", "3"),
	default: "off",
});

/** Whether paragraphs and list items reach both edges in the preview. On until they turn it off. */
export const JustifyText = markdownPlugin.preference<"off" | "on">("justify", {
	version: 1,
	schema: oneOf("off", "on"),
	default: "on",
});

/** The view a note opens in: Live (the text drawn as it reads, editable), Read, or Write (the Markdown as written). */
export type OpenIn = "live" | "read" | "write";

/** The person's view a note opens in, for all of their pages. Live until they choose another. */
export const OpenIn = markdownPlugin.preference<OpenIn>("open-in", {
	version: 1,
	schema: oneOf("live", "read", "write"),
	default: "live",
});

/** Whether the cursor's line stays in the middle of the pane: typewriter scrolling. */
export const Typewriter = markdownPlugin.preference<"off" | "on">("typewriter", {
	version: 1,
	schema: oneOf("off", "on"),
	default: "off",
});

/** Whether the editor underlines filler words, the passive, words said twice and clichés (`prose.ts`). */
export type ProseMode = "off" | "on";

/** The person's prose checks, for all of their pages. Off until they turn them on. */
export const ProseChecks = markdownPlugin.preference<ProseMode>("prose-checks", {
	version: 1,
	schema: oneOf("off", "on"),
	default: "off",
});

/** Whether every paragraph but the cursor's fades: focus mode. */
export const FocusMode = markdownPlugin.preference<"off" | "on">("focus", {
	version: 1,
	schema: oneOf("off", "on"),
	default: "off",
});

/** Where zen mode writes: the note's pane alone, zoomed and without the sidebar, or the whole screen. */
export const ZenWhere = markdownPlugin.preference<"pane" | "screen">("zen", {
	version: 1,
	schema: oneOf("pane", "screen"),
	default: "pane",
});
