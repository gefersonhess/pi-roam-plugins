// The editor as the viewer a Markdown file opens in. The File pane shows a file by its first viewer in plugin order,
// and Pi Roam's own rendered viewer (`pi.files.markdown`) comes before this plugin's, with no way to give a plugin's
// viewer the start. So, while the page shows, each file the pane starts in the rendered viewer is moved to the editor
// once (the pane's own `choose`, as its viewers menu calls it); the rendered view and the text stay choices in that
// menu, and a file the person moves back to Rendered stays there.

import { useEffect } from "react";
import { markdownPlugin } from "./plugin.ts";

/** The editor's viewer name, as `web.tsx` registers it. */
export const EDITOR_VIEWER = markdownPlugin.id("editor");
/** Pi Roam's rendered Markdown viewer, which the File pane starts with. */
export const RENDERED_VIEWER = "pi.files.markdown";

/** What the File pane's viewers menu holds: the file's viewers and how one is chosen. */
type Showing = {
	readonly viewers: readonly { readonly viewer: string }[];
	readonly choose: (viewer: string) => void;
};

/** A React fiber, as far as this file reads it. */
type Fiber = { readonly memoizedProps?: unknown; readonly return?: Fiber | null };

/** How far up from the viewers menu's button its `showing` prop is looked for (13 steps in Pi Roam 1.12). */
const FIBER_STEPS = 60;

/**
 * The File pane's `choose` for the file whose viewers menu button is `button`, read from the menu's props through
 * React's fiber of the button; `undefined` when it isn't there or the editor isn't among its viewers.
 */
export function chooserOf(button: object): ((viewer: string) => void) | undefined {
	const key = Object.keys(button).find((each) => each.startsWith("__reactFiber$"));
	let fiber = key === undefined ? undefined : (button as Record<string, Fiber | undefined>)[key];
	for (let step = 0; fiber != null && step < FIBER_STEPS; step++, fiber = fiber.return) {
		const showing = (fiber.memoizedProps as { readonly showing?: Showing } | null | undefined)?.showing;
		if (showing === undefined || typeof showing.choose !== "function") continue;
		return showing.viewers.some((each) => each.viewer === EDITOR_VIEWER) ? showing.choose : undefined;
	}
	return undefined;
}

/** Moves each Markdown file the File pane starts rendered to the editor, once per file shown (see the file's head). */
export function FirstViewerHold() {
	useEffect(() => {
		// The file each sheet was last looked at for: a sheet showing another file is looked at again.
		const looked = new WeakMap<Element, string>();
		const check = () => {
			for (const sheet of document.querySelectorAll<HTMLElement>("[data-files-file]")) {
				const path = sheet.dataset.filesFile;
				const shown = sheet.querySelector<HTMLElement>("[data-files-shown]")?.dataset.filesShown;
				if (path === undefined || shown === undefined || looked.get(sheet) === path) continue;
				const button = sheet.querySelector("[data-files-viewers]");
				// The menu draws once the file has several viewers: until then, look again at the next change.
				if (shown === RENDERED_VIEWER && button === null) continue;
				looked.set(sheet, path);
				if (shown === RENDERED_VIEWER && button !== null) chooserOf(button)?.(EDITOR_VIEWER);
			}
		};
		const observer = new MutationObserver(check);
		observer.observe(document.body, {
			subtree: true,
			childList: true,
			attributes: true,
			attributeFilter: ["data-files-file", "data-files-shown"],
		});
		check();
		return () => observer.disconnect();
	}, []);
	return null;
}
