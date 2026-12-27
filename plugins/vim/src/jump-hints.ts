export interface HintTarget {
	readonly label: string;
	readonly element: HTMLElement;
	readonly top: number;
	readonly left: number;
}

const DEFAULT_ALPHABET = "asdfghjklweio";

/**
 * Generates prefix-free home-row hint labels for `count` targets.
 * With <= alphabet.length targets, single-letter hints are used; for larger counts, two-letter hints avoid prefixes.
 */
export function generateHintLabels(count: number, alphabet: string = DEFAULT_ALPHABET): readonly string[] {
	if (count <= 0) return [];
	const chars = Array.from(new Set(alphabet.toLowerCase().split(""))).filter((c) => /^[a-z]$/.test(c));
	if (chars.length === 0) return [];
	if (count <= chars.length) {
		return chars.slice(0, count);
	}
	const labels: string[] = [];
	for (const first of chars) {
		for (const second of chars) {
			labels.push(first + second);
			if (labels.length === count) return labels;
		}
	}
	return labels;
}

const HINTABLE_SELECTOR = [
	"[data-mention-open]",
	"a[href]",
	"button:not([disabled])",
	'[role="tab"]',
	'[role="button"]:not([aria-disabled="true"])',
	"[data-rail-row]",
].join(", ");

/**
 * Collects visible interactive elements in `root` within the current viewport and assigns home-row labels.
 */
export function collectHintTargets(root: ParentNode, viewport: { width: number; height: number }): readonly HintTarget[] {
	const raw = Array.from(root.querySelectorAll<HTMLElement>(HINTABLE_SELECTOR));
	const visible: { element: HTMLElement; top: number; left: number }[] = [];
	const seen = new Set<HTMLElement>();

	for (const el of raw) {
		if (seen.has(el)) continue;
		seen.add(el);
		if (el.closest("[data-vim-which-key], [data-vim-hints]")) continue;
		const style = window.getComputedStyle(el);
		if (style.display === "none" || style.visibility === "hidden" || Number(style.opacity) === 0) continue;
		const rect = el.getBoundingClientRect();
		if (rect.width < 4 || rect.height < 4) continue;
		if (rect.bottom <= 0 || rect.right <= 0 || rect.top >= viewport.height || rect.left >= viewport.width) continue;
		visible.push({
			element: el,
			top: Math.max(2, Math.round(rect.top)),
			left: Math.max(2, Math.round(rect.left)),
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
