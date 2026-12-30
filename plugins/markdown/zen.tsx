// Zen mode for the whole page: its command (Cmd/Ctrl+Alt+Z, Pi Roam's, so Keyboard shortcuts can change it) works with
// the focus anywhere, the chat too. It goes to the note on screen: the editor the focus is in, else the one last used
// of those showing. With no note showing, the page itself goes quiet: the focused pane zoomed and the sidebar hidden,
// and the same keys bring them back.
import { useCommand, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { CommandMenu, commandsAt, runCommand } from "@earendil-works/pi-roam/v1/web/kit";
import { useRef } from "react";
import { ZenCommand } from "./commands.ts";

/** An open editor, as zen mode reaches it: its box on the page, and what turns its zen mode on or off. */
type ZenEditor = {
	readonly root: HTMLElement;
	readonly toggle: () => void;
	readonly inZen: () => boolean;
	used: number;
};

/** The open editors. */
const EDITORS = new Set<ZenEditor>();

/** Makes the editor at `root` one zen mode reaches; answers what marks it used and what forgets it. */
export function zenEditor(
	root: HTMLElement,
	toggle: () => void,
	inZen: () => boolean,
): { readonly use: () => void; readonly forget: () => void } {
	const editor: ZenEditor = { root, toggle, inZen, used: Date.now() };
	EDITORS.add(editor);
	return {
		use: () => {
			editor.used = Date.now();
		},
		forget: () => EDITORS.delete(editor),
	};
}

/** Whether `element` shows: in the page, and laid out (a hidden tab's isn't). */
const shows = (element: HTMLElement) => element.isConnected && element.getClientRects().length > 0;

/** The editor zen mode goes to now (see the file's head). */
function editorNow(): ZenEditor | undefined {
	// One in zen mode first: the keys take it out again, wherever the focus went meanwhile.
	const inZen = [...EDITORS].find((editor) => editor.inZen());
	if (inZen !== undefined) return inZen;
	const focused = document.activeElement;
	const shown = [...EDITORS].filter(({ root }) => shows(root));
	return (
		shown.find(({ root }) => focused !== null && root.contains(focused)) ?? shown.sort((a, b) => b.used - a.used)[0]
	);
}

/** The page's zen mode while no note shows: what it changed, to put back. */
let quiet: { readonly zoomed: boolean; readonly sidebar: boolean } | undefined;

/** The page hold that handles zen mode's command for the whole page. */
export function ZenHold() {
	const menu = useRegistry(CommandMenu);
	const menuNow = useRef(menu);
	menuNow.current = menu;
	useCommand(ZenCommand, () => {
		const editor = editorNow();
		if (editor !== undefined) {
			editor.used = Date.now();
			editor.toggle();
			return;
		}
		const run = (ids: readonly string[]) => {
			const handled = commandsAt(document.activeElement);
			const match = ids.map((id) => handled.find((each) => each.command === id)).find((each) => each !== undefined);
			if (match !== undefined) runCommand(match.command, () => match.handler.run(undefined), menuNow.current);
			return match !== undefined;
		};
		if (quiet === undefined) quiet = { zoomed: run(["pi.layout.zoom"]), sidebar: run(["pi.coding.hide-sidebar"]) };
		else {
			if (quiet.zoomed) run(["pi.layout.zoom"]);
			if (quiet.sidebar) run(["pi.coding.show-sidebar"]);
			quiet = undefined;
		}
	});
	return null;
}
