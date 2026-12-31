export interface HintTarget {
	readonly label: string;
	readonly element: HTMLElement;
	readonly top: number;
	readonly left: number;
}

const DEFAULT_ALPHABET = "asdfghjklewrio";

/**
 * Generates prefix-free home-row hint labels for `count` targets.
 * With <= alphabet.length targets, single-letter hints are used; for larger counts, multi-letter hints avoid prefixes.
 */
export function generateHintLabels(
	count: number,
	alphabet: string = DEFAULT_ALPHABET,
): readonly string[] {
	if (count <= 0) return [];
	const chars = Array.from(new Set(alphabet.toLowerCase().split(""))).filter(
		(c) => /^[a-z]$/.test(c),
	);
	if (chars.length === 0) return [];
	let labels = [""];
	while (labels.length < count) {
		labels = labels.flatMap((label) => chars.map((ch) => label + ch));
	}
	return labels.slice(0, count);
}

const HINTABLE_SELECTOR = [
	"[data-mention-open]",
	"a[href]",
	"button:not([disabled])",
	'[role="button"]:not([aria-disabled="true"])',
	'[role="tab"]',
	'[role="menuitem"]',
	'[role="checkbox"]',
	'[role="switch"]',
	'[role="radio"]',
	'[role="option"]',
	'[role="combobox"]',
	"[data-rail-row]",
	"[data-coding-row]",
	"[data-coding-thing]",
	"summary",
].join(", ");

const UNUSABLE_SELECTOR =
	":disabled, [data-disabled], [aria-disabled=true], [aria-hidden=true]";

const TYPING_SELECTOR =
	'input:not([type="button"], [type="checkbox"], [type="radio"], [type="submit"], [type="range"]), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]';

/**
 * Returns the topmost visible overlay (`[data-command-scope="overlay"]`) if one is open.
 */
export function topmostVisibleOverlay(
	doc: Document = document,
): HTMLElement | undefined {
	const overlays = Array.from(
		doc.querySelectorAll<HTMLElement>('[data-command-scope="overlay"]'),
	);
	return overlays
		.filter((el) => {
			if (el.closest("[inert]") !== null) return false;
			const rect = el.getBoundingClientRect();
			return (
				rect.width > 0 &&
				rect.height > 0 &&
				window.getComputedStyle(el).visibility !== "hidden"
			);
		})
		.at(-1);
}

/**
 * Collects visible, unobstructed interactive elements in `root` (or the topmost overlay if open) within the current
 * viewport and assigns home-row labels.
 */
export function collectHintTargets(
	root: ParentNode,
	viewport: { width: number; height: number },
): readonly HintTarget[] {
	const doc =
		root instanceof Document ? root : (root.ownerDocument ?? document);
	const effectiveRoot: ParentNode = topmostVisibleOverlay(doc) ?? root;
	const raw = Array.from(
		effectiveRoot.querySelectorAll<HTMLElement>(HINTABLE_SELECTOR),
	);
	const visible: { element: HTMLElement; top: number; left: number }[] = [];
	const seen = new Set<HTMLElement>();

	for (const el of raw) {
		if (seen.has(el)) continue;
		seen.add(el);
		if (el.closest("[data-vim-which-key], [data-vim-hints], [inert]") !== null)
			continue;
		if (el.closest(UNUSABLE_SELECTOR) !== null) continue;
		const style = window.getComputedStyle(el);
		if (
			style.display === "none" ||
			style.visibility === "hidden" ||
			Number(style.opacity) === 0
		)
			continue;
		const rect = el.getBoundingClientRect();
		if (rect.width < 4 || rect.height < 4) continue;
		if (
			rect.bottom <= 0 ||
			rect.right <= 0 ||
			rect.top >= viewport.height ||
			rect.left >= viewport.width
		)
			continue;

		// Verify the element is not covered by another surface when `elementFromPoint` is available.
		if (typeof doc.elementFromPoint === "function") {
			const x = Math.min(
				viewport.width - 1,
				Math.max(0, rect.left + Math.min(rect.width / 2, 12)),
			);
			const y = rect.top + rect.height / 2;
			if (y < 0 || y > viewport.height) continue;
			const topEl = doc.elementFromPoint(x, y);
			if (topEl !== null && !el.contains(topEl) && !topEl.contains(el))
				continue;
		}

		visible.push({
			element: el,
			top: Math.max(2, Math.round(rect.top - 4)),
			left: Math.max(2, Math.round(rect.left - 4)),
		});
	}

	const labels = generateHintLabels(visible.length);
	return visible.slice(0, labels.length).map((item, index) => ({
		label: labels[index] ?? "",
		element: item.element,
		top: item.top,
		left: item.left,
	}));
}

/**
 * Presses `element` with a full pointer + mouse + click sequence: some Pi Roam rows, Radix menus, and radio controls
 * respond on `pointerdown` / `mousedown` rather than `click` alone.
 */
export function pressHintElement(element: HTMLElement): void {
	element.focus({ preventScroll: true });
	if (element.closest(TYPING_SELECTOR) !== null) return;
	const init = { bubbles: true, cancelable: true, composed: true, button: 0 };
	const pointer = {
		...init,
		isPrimary: true,
		pointerId: 1,
		pointerType: "mouse",
	};
	if (typeof PointerEvent === "function") {
		element.dispatchEvent(
			new PointerEvent("pointerdown", { ...pointer, buttons: 1 }),
		);
	}
	if (typeof MouseEvent === "function") {
		element.dispatchEvent(new MouseEvent("mousedown", { ...init, buttons: 1 }));
	}
	if (typeof PointerEvent === "function") {
		element.dispatchEvent(new PointerEvent("pointerup", pointer));
	}
	if (typeof MouseEvent === "function") {
		element.dispatchEvent(new MouseEvent("mouseup", init));
	}
	element.click();
}
