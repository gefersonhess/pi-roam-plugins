/**
 * Archive the sidebar row that has the focus (`dd` in the sidebar), through the row's own menu: it opens the row's menu
 * (Shift+F10, as the coding rail binds it, or its ⋯ when the key does nothing) and picks its Archive item
 * (`data-coding-action="pi.coding.archive"`). The rail decides what may be archived: a row whose menu has no Archive
 * (no Move above it, the root) is left as it was and the menu closed.
 */

export type SidebarArchiveResult = "archived" | "not-allowed" | "no-row";

const ARCHIVE_ITEM =
	'[data-coding-menu] [data-coding-action="pi.coding.archive"]';
const ROW = "a[data-coding-row], a[data-coding-thing]";

/** The row a focus in the sidebar stands on, or `null`. */
export function focusedSidebarRow(active: Element | null): HTMLElement | null {
	if (active === null || active.closest("[data-coding-sidebar]") === null)
		return null;
	return (
		active.closest<HTMLElement>(ROW) ??
		(active.matches(ROW) ? (active as HTMLElement) : null)
	);
}

/** Opens `row`'s menu and clicks its Archive item, waiting up to `timeoutMs` for the menu's items to load. */
export async function archiveSidebarRow(
	row: HTMLElement,
	timeoutMs = 2000,
): Promise<SidebarArchiveResult> {
	const doc = row.ownerDocument;
	row.dispatchEvent(
		new KeyboardEvent("keydown", {
			key: "F10",
			code: "F10",
			shiftKey: true,
			bubbles: true,
			cancelable: true,
		}),
	);
	if (doc.querySelector("[data-coding-menu]") === null) {
		// No key (rebound or a phone): the line's ⋯ opens the same menu.
		const more = moreButtonOf(row);
		more?.dispatchEvent(
			new PointerEvent("pointerdown", {
				bubbles: true,
				button: 0,
				pointerType: "mouse",
			}),
		);
		more?.click();
	}
	const started = Date.now();
	while (Date.now() - started < timeoutMs) {
		const item = doc.querySelector<HTMLElement>(ARCHIVE_ITEM);
		if (item !== null) {
			item.click();
			return "archived";
		}
		// Items drawn without Archive: the reader may not archive it.
		const menu = doc.querySelector("[data-coding-menu]");
		if (
			menu?.querySelector("[data-coding-action]") &&
			!menu.querySelector("[data-coding-menu-loading]")
		)
			break;
		await new Promise((resolve) => requestAnimationFrame(resolve));
	}
	closeMenu(doc);
	return "not-allowed";
}

function moreButtonOf(row: HTMLElement): HTMLElement | null {
	let at: HTMLElement | null = row.parentElement;
	for (let i = 0; i < 4 && at !== null; i++) {
		const more = at.querySelector<HTMLElement>("[data-coding-more]");
		if (more !== null) return more;
		at = at.parentElement;
	}
	return null;
}

function closeMenu(doc: Document): void {
	const menu = doc.querySelector<HTMLElement>("[data-coding-menu]");
	menu?.dispatchEvent(
		new KeyboardEvent("keydown", {
			key: "Escape",
			code: "Escape",
			bubbles: true,
			cancelable: true,
		}),
	);
}
