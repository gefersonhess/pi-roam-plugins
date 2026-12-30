import type { EditorView } from "@codemirror/view";
import { type ReactNode, useEffect, useRef, useState } from "react";

type Choice = { readonly key: string; readonly face: ReactNode; readonly choose: () => void };

type Props = {
	readonly view: EditorView;
	readonly label: string;
	readonly choices: readonly Choice[];
	readonly onClose: () => void;
};

/** A list to pick from while typing. The field keeps the focus, and its arrow keys, Enter and Tab choose here. */
export function Choices({ view, label, choices, onClose }: Props) {
	const [at, setAt] = useState(0);
	const list = useRef<HTMLDivElement>(null);
	const current = Math.min(at, choices.length - 1);
	const press = (event: KeyboardEvent) => {
		if (event.metaKey || event.ctrlKey || event.isComposing) return;
		const { key } = event;
		if (key === "Escape") onClose();
		else if (choices.length === 0) return;
		else if (key === "ArrowDown") setAt((current + 1) % choices.length);
		else if (key === "ArrowUp") setAt((current + choices.length - 1) % choices.length);
		else if (key === "Enter" || (key === "Tab" && !event.shiftKey)) choices[current]!.choose();
		else return;
		event.preventDefault();
		event.stopPropagation();
	};
	const pressLater = useRef(press);
	useEffect(() => {
		pressLater.current = press;
	});
	useEffect(() => {
		// Around the text and before it, so that the text never sees a key that chooses.
		const pressed = (event: KeyboardEvent) => pressLater.current(event);
		view.dom.addEventListener("keydown", pressed, true);
		return () => view.dom.removeEventListener("keydown", pressed, true);
	}, [view]);
	useEffect(() => {
		const option = list.current?.children[current];
		option?.scrollIntoView({ block: "nearest" });
		// An id can't name an element outside the field's shadow root.
		view.contentDOM.ariaActiveDescendantElement = option ?? null;
	});
	useEffect(
		() => () => {
			view.contentDOM.ariaActiveDescendantElement = null;
		},
		[view],
	);
	return (
		<div aria-label={label} ref={list} role="listbox">
			{choices.map(({ key, face, choose }, i) => (
				// biome-ignore lint/a11y/useKeyWithClickEvents: the field takes the keys
				<div aria-selected={i === current} key={key} onClick={choose} role="option" tabIndex={-1}>
					{face}
				</div>
			))}
		</div>
	);
}
