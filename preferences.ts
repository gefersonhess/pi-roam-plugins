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

/** The person's vimrc for the editor: Obsidian's Vimrc Support's lines (`vimrc.ts` reads them). Empty until set. */
export const VimRc = markdownPlugin.preference<string>("vimrc", {
	version: 1,
	schema: str({ max: 65536 }),
	default: "",
});
