import { defineFacet } from "@earendil-works/pi-roam/v1";
import { pageHold } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect } from "react";
import { shortFileLabel } from "./src/short-file-label.ts";
import "./workbench.css";

const FILE_CHIP_NAME_SELECTOR = '[data-mention-open="pi.files.file"] [data-file-chip="name"]';

export default defineFacet((_host, self) => {
	pageHold(self, WorkbenchHold);
});

function WorkbenchHold() {
	useLayoutEffect(() => {
		shortenFileChips(document);
		const observer = new MutationObserver((records) => {
			for (const record of records) {
				for (const node of record.addedNodes) {
					if (node instanceof Element) {
						shortenFileChips(node);
					}
				}
			}
		});
		observer.observe(document.body, { childList: true, subtree: true });
		return () => {
			observer.disconnect();
		};
	}, []);

	return null;
}

function shortenFileChips(root: ParentNode): void {
	if (root instanceof HTMLElement && root.matches(FILE_CHIP_NAME_SELECTOR)) {
		applyShortLabel(root);
	}
	for (const el of root.querySelectorAll<HTMLElement>(FILE_CHIP_NAME_SELECTOR)) {
		applyShortLabel(el);
	}
}

function applyShortLabel(el: HTMLElement): void {
	const raw = el.textContent;
	if (!raw) {
		return;
	}
	const short = shortFileLabel(raw);
	if (el.dataset.shortLabel !== short) {
		el.dataset.shortLabel = short;
	}
}
