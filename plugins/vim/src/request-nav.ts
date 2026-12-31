import { pressHintElement, topmostVisibleOverlay } from "./jump-hints.ts";

export interface ControlRect {
	readonly left: number;
	readonly top: number;
	readonly right: number;
	readonly bottom: number;
}

const REQUEST_SELECTOR =
	'[data-transcript-entry="pi.things.request"], [data-request-pane]';
const PRESSABLE_SELECTOR = [
	"a[href]",
	"button",
	'[role="button"]',
	'[role="tab"]',
	'[role="menuitem"]',
	'[role="checkbox"]',
	'[role="switch"]',
	'[role="radio"]',
	'[role="option"]',
	'[role="combobox"]',
	'[contenteditable="true"]',
	"input",
	"textarea",
	"select",
	"summary",
].join(", ");

const CLOSES_SELECTOR = "[data-sheet-close], [data-command-close]";
const UNUSABLE_SELECTOR =
	":disabled, [data-disabled], [aria-disabled=true], [aria-hidden=true]";
const PICKED_SELECTOR =
	'[role="radio"], [role="checkbox"], [role="switch"], [type="radio"], [type="checkbox"]';
const TYPING_SELECTOR =
	'input:not([type="button"], [type="checkbox"], [type="radio"], [type="submit"], [type="range"]), textarea, select, [contenteditable]:not([contenteditable="false"]), [role="textbox"]';

export const FRAMED_FIELD_ATTR = "data-vim-framed-field";

const framedFields = new WeakMap<Element, HTMLElement>();

export function isElementShown(
	element: Element | null | undefined,
): element is HTMLElement {
	if (!(element instanceof HTMLElement) || element.closest("[inert]") !== null)
		return false;
	const box = element.getBoundingClientRect();
	return (
		box.width > 0 &&
		box.height > 0 &&
		window.getComputedStyle(element).visibility !== "hidden"
	);
}

export function isTypingControl(
	element: Element | null | undefined,
): element is HTMLElement {
	return (
		element instanceof HTMLElement && element.closest(TYPING_SELECTOR) !== null
	);
}

export function isPickedControl(element: Element | null | undefined): boolean {
	return element?.matches(PICKED_SELECTOR) === true;
}

export function isControlChecked(element: Element): boolean {
	return element instanceof HTMLInputElement
		? element.checked
		: element.getAttribute("aria-checked") === "true";
}

export function fieldTextValue(element: Element | null): string {
	if (
		element instanceof HTMLInputElement ||
		element instanceof HTMLTextAreaElement
	) {
		return element.value;
	}
	return element?.textContent ?? "";
}

/**
 * Pure geometric helper: finds the nearest control in `items` to the `left` or `right` of `from`,
 * prioritizing controls on the same horizontal row.
 */
export function chooseControlBeside<T extends ControlRect>(
	items: readonly T[],
	from: ControlRect,
	direction: "left" | "right",
): T | undefined {
	let best: T | undefined;
	let bestScore = Number.POSITIVE_INFINITY;

	for (const item of items) {
		if (item === from) continue;
		const across =
			direction === "right" ? item.left - from.right : from.left - item.right;
		if (across < -1) continue;
		const apart = Math.max(0, item.top - from.bottom, from.top - item.bottom);
		const score = across + apart * 4;
		if (score < bestScore) {
			bestScore = score;
			best = item;
		}
	}

	return best;
}

/**
 * Returns the agent request element (`[data-transcript-entry="pi.things.request"]` or `[data-request-pane]`)
 * containing `element`, if any.
 */
export function requestContaining(element: Element | null): HTMLElement | null {
	return element?.closest<HTMLElement>(REQUEST_SELECTOR) ?? null;
}

/**
 * Returns all interactive controls inside `root` (excluding dialog close buttons and disabled/hidden elements).
 */
export function interactiveControlsIn(
	root: HTMLElement,
): readonly HTMLElement[] {
	return Array.from(
		root.querySelectorAll<HTMLElement>(PRESSABLE_SELECTOR),
	).filter(
		(each) =>
			isElementShown(each) &&
			!each.matches(CLOSES_SELECTOR) &&
			each.closest(UNUSABLE_SELECTOR) === null,
	);
}

/**
 * Returns all open, actionable agent requests in `scope` (newest last).
 */
export function openAgentRequests(
	scope: ParentNode = document,
): readonly HTMLElement[] {
	return Array.from(
		scope.querySelectorAll<HTMLElement>(REQUEST_SELECTOR),
	).filter(
		(req) => isElementShown(req) && interactiveControlsIn(req).length > 0,
	);
}

/**
 * Returns the active choice container (either the topmost modal overlay or the focused agent request).
 */
export function activeChoiceContainer(
	doc: Document = document,
): HTMLElement | null {
	return topmostVisibleOverlay(doc) ?? requestContaining(doc.activeElement);
}

/**
 * Resolves the logical control currently focused (unwrapping a framed text field if the frame holds focus).
 */
export function currentFocusedControl(
	doc: Document = document,
): HTMLElement | null {
	const at = doc.activeElement;
	if (at !== null && at.hasAttribute(FRAMED_FIELD_ATTR)) {
		const field = framedFields.get(at);
		if (field?.isConnected) return field;
	}
	return at instanceof HTMLElement && at !== doc.body ? at : null;
}

/**
 * Whether keyboard focus is currently on a text field's outer frame (so `j/k` can step past it without typing,
 * and `i` or `Enter` enters the field to type).
 */
export function isOnFramedField(doc: Document = document): boolean {
	return (
		isTypingControl(currentFocusedControl(doc)) &&
		!isTypingControl(doc.activeElement)
	);
}

/**
 * Focuses `element` as a navigable control: if `element` is a text input, focuses its parent frame with
 * `[data-vim-framed-field]` so `j/k` continue moving between choices until the person presses `i` or `Enter`.
 */
export function focusChoiceControl(element: HTMLElement): void {
	const frame = isTypingControl(element) ? element.parentElement : null;
	if (frame !== null) {
		framedFields.set(frame, element);
		frame.setAttribute(FRAMED_FIELD_ATTR, "");
		if (!frame.hasAttribute("tabindex")) frame.tabIndex = -1;
	}
	(frame ?? element).focus({ preventScroll: true });
	element.scrollIntoView({ block: "nearest", inline: "nearest" });
}

/**
 * Focuses an agent request safely: lands on its first radio/checkbox choice or framed field, never directly on a
 * submit/approve button so an accidental `Enter` cannot approve or decline.
 */
export function enterAgentRequest(
	request: HTMLElement,
	preferred?: HTMLElement,
): void {
	request.scrollIntoView({ block: "nearest" });
	const controls = interactiveControlsIn(request);
	const firstSafe =
		preferred ?? controls.find((c) => isPickedControl(c) || isTypingControl(c));
	if (firstSafe !== undefined) {
		focusChoiceControl(firstSafe);
		return;
	}
	if (!request.hasAttribute("tabindex")) request.tabIndex = -1;
	request.focus({ preventScroll: true });
}

/**
 * Jumps to the newest unanswered agent request (or cycles to the previous open request when already inside one).
 */
export function focusNextAgentRequest(scope: ParentNode = document): boolean {
	const requests = openAgentRequests(scope);
	if (requests.length === 0) return false;
	const active = document.activeElement;
	const currentIndex = requests.findIndex((req) => req.contains(active));
	const target =
		currentIndex === -1 ? requests.at(-1) : requests.at(currentIndex - 1);
	if (target === undefined) return false;
	enterAgentRequest(target);
	return true;
}

/**
 * Steps `delta` (`1`, `-1`, `"first"`, `"last"`) through the controls of the active request or dialog.
 */
export function stepChoiceControl(
	delta: number | "first" | "last",
	doc: Document = document,
): boolean {
	const root = activeChoiceContainer(doc);
	if (root === null) return false;
	const all = interactiveControlsIn(root);
	if (all.length === 0) return false;
	const current = currentFocusedControl(doc);
	const at = current === null ? -1 : all.indexOf(current);

	let nextIndex: number;
	if (delta === "first") {
		nextIndex = 0;
	} else if (delta === "last") {
		nextIndex = all.length - 1;
	} else if (at === -1) {
		nextIndex =
			delta > 0
				? Math.min(all.length - 1, delta - 1)
				: Math.max(0, all.length + delta);
	} else {
		nextIndex = Math.max(0, Math.min(all.length - 1, at + delta));
	}

	const target = all[nextIndex];
	if (target === undefined) return false;
	focusChoiceControl(target);
	return true;
}

/**
 * Steps horizontally (`left` / `right`) to the nearest control on the same row in the active request or dialog.
 */
export function stepChoiceControlBeside(
	direction: "left" | "right",
	doc: Document = document,
): boolean {
	const root = activeChoiceContainer(doc);
	if (root === null) return false;
	const all = interactiveControlsIn(root);
	if (all.length === 0) return false;
	const current = currentFocusedControl(doc);
	if (current === null || !all.includes(current)) {
		const first = all[0];
		if (first !== undefined) focusChoiceControl(first);
		return first !== undefined;
	}

	const boxes = all.map((el) => {
		const r = el.getBoundingClientRect();
		return { el, left: r.left, top: r.top, right: r.right, bottom: r.bottom };
	});
	const fromBox = boxes.find((b) => b.el === current);
	if (fromBox === undefined) return false;
	const chosen = chooseControlBeside(boxes, fromBox, direction);
	if (chosen !== undefined) {
		focusChoiceControl(chosen.el);
		return true;
	}
	return false;
}

/**
 * Enters Insert/typing mode on the focused framed field (or first text field) inside the active request or dialog.
 */
export function writeInChoiceField(doc: Document = document): boolean {
	const root = activeChoiceContainer(doc);
	if (root === null) return false;
	const all = interactiveControlsIn(root);
	const current = currentFocusedControl(doc);
	const target =
		isOnFramedField(doc) && current !== null
			? current
			: all.find(isTypingControl);
	if (target === undefined) return false;
	target.focus();
	return true;
}

function submitButtonOf(element: Element): HTMLElement | undefined {
	const form = element.closest("form");
	if (form === null) return undefined;
	return Array.from(form.querySelectorAll<HTMLElement>('[type="submit"]')).find(
		(btn) => isElementShown(btn) && btn.closest(UNUSABLE_SELECTOR) === null,
	);
}

/**
 * Picks/toggles the focused choice control (`Space`). If on a framed text field, enters the field to type.
 */
export function pickChoiceControl(doc: Document = document): boolean {
	if (isOnFramedField(doc)) return writeInChoiceField(doc);
	const root = activeChoiceContainer(doc);
	if (root === null) return false;
	const all = interactiveControlsIn(root);
	const current = currentFocusedControl(doc);
	const target =
		current !== null && all.includes(current) ? current : undefined;
	if (target === undefined) return false;
	pressHintElement(target);
	return true;
}

/**
 * Two-step safe `Enter` on a choice control:
 * - If focused on an unpicked radio choice, picks it first.
 * - If focused on an already-picked choice (or non-empty request field) with an enabled submit button, submits the form.
 * - Otherwise presses the focused control.
 */
export function pressOrSubmitChoiceControl(doc: Document = document): boolean {
	const root = activeChoiceContainer(doc);
	if (root === null) return false;
	const all = interactiveControlsIn(root);
	const current = currentFocusedControl(doc);
	const target =
		current !== null && all.includes(current) ? current : undefined;
	if (target === undefined) return false;

	const ready = isOnFramedField(doc)
		? requestContaining(target) !== null && fieldTextValue(target).trim() !== ""
		: isPickedControl(target) &&
			(isControlChecked(target) ||
				!target.matches('[role="radio"], [type="radio"]'));

	const submit = ready ? submitButtonOf(target) : undefined;
	if (submit === undefined) {
		return pickChoiceControl(doc);
	}
	pressHintElement(submit);
	return true;
}
