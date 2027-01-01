// Live's drawn blocks (`live-blocks.ts`): each widget's element gets a React portal here, with the block's source drawn
// by Elanor's Markdown as the preview draws it (GitHub's tags, the preview's Jira blocks). Drawn once in the editor's
// page, so the portals share its contexts (messages, theme). The editor is told to measure again once a block is
// drawn, and whenever its size changes after (diagrams and formulas draw late).
import type { EditorView } from "@codemirror/view";
import { githubTags } from "@earendil-works/elanor-markdown/core";
import { Markdown } from "@earendil-works/elanor-markdown/react";
import { createPortal } from "@earendil-works/pi-roam/v1/web";
import { memo, type ReactNode, useCallback, useLayoutEffect, useSyncExternalStore } from "react";
import { PREVIEW_COMPONENTS } from "./jira-block.tsx";
import { LIVE_SLOTS, type Slot } from "./live-blocks.ts";

export { LIVE_SLOTS, type Slot } from "./live-blocks.ts";

const NONE: readonly Slot[] = [];

/** One portal per drawn block of `view`. */
export function LivePortals({ view }: { view: EditorView | undefined }): ReactNode {
	const subscribe = useCallback(
		(listener: () => void) => (view === undefined ? () => {} : LIVE_SLOTS.subscribe(view, listener)),
		[view],
	);
	const slots = useSyncExternalStore(subscribe, () => (view === undefined ? NONE : LIVE_SLOTS.of(view)));
	if (view === undefined) return null;
	return slots.map((slot) =>
		createPortal(<Block element={slot.element} source={slot.source} view={view} />, slot.element, String(slot.key)),
	);
}

/** A block's Markdown, the editor measured again when it is drawn or its size changes. */
const Block = memo(function Block({
	element,
	source,
	view,
}: {
	readonly element: HTMLElement;
	readonly source: string;
	readonly view: EditorView;
}) {
	useLayoutEffect(() => {
		view.requestMeasure();
		const sized = new ResizeObserver(() => view.requestMeasure());
		sized.observe(element);
		return () => sized.disconnect();
	}, [element, view]);
	return <Markdown allowedTags={githubTags} components={PREVIEW_COMPONENTS} text={source} />;
});
