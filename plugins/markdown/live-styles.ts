// The page's style sheets in the editor's shadow root, so what Live draws there (Elanor's Markdown in its blocks, the
// plugin's CSS module rules) looks as it does in the preview. The page's CSP refuses `<style>`, so each sheet's rules
// are copied into a constructable sheet the shadow root adopts, beside its own (CodeMirror's among them). Sheets from
// another origin can't be read and are left out. Copied again when the page's sheets change.

/** Copies of the page's sheets, by the sheet and its text, so an unchanged sheet isn't parsed again. */
const copies = new WeakMap<CSSStyleSheet, { readonly text: string; readonly copy: CSSStyleSheet }>();

/** `sheet`'s rules as text, or `undefined` when they can't be read (another origin) or it is off. */
function textOf(sheet: CSSStyleSheet): string | undefined {
	if (sheet.disabled) return undefined;
	let rules: CSSRuleList;
	try {
		rules = sheet.cssRules;
	} catch {
		return undefined;
	}
	// `@import` can't be in a constructable sheet: the imported sheet is copied on its own.
	const text = Array.from(rules, (rule) => (rule instanceof CSSImportRule ? "" : rule.cssText)).join("\n");
	const media = sheet.media.mediaText;
	return media === "" || media === "all" ? text : `@media ${media} {\n${text}\n}`;
}

/** The sheets `sheet` imports, and theirs. */
function importsOf(sheet: CSSStyleSheet): CSSStyleSheet[] {
	try {
		return Array.from(sheet.cssRules).flatMap((rule) =>
			rule instanceof CSSImportRule && rule.styleSheet !== null
				? [rule.styleSheet, ...importsOf(rule.styleSheet)]
				: [],
		);
	} catch {
		return [];
	}
}

/** A copy of each of the page's sheets, in the page's order. */
function pageSheets(): CSSStyleSheet[] {
	const made: CSSStyleSheet[] = [];
	for (const sheet of Array.from(document.styleSheets)) {
		for (const each of [...importsOf(sheet), sheet]) {
			const text = textOf(each);
			if (text === undefined) continue;
			const known = copies.get(each);
			if (known?.text === text) {
				made.push(known.copy);
				continue;
			}
			const copy = new CSSStyleSheet();
			try {
				copy.replaceSync(text);
			} catch {
				continue;
			}
			copies.set(each, { text, copy });
			made.push(copy);
		}
	}
	// The page's constructed sheets can be adopted as they are.
	made.push(...document.adoptedStyleSheets);
	return made;
}

/** Mirrors the page's sheets into `shadow` (see the file's head) until the function it gives is called. */
export function mirrorPageStyles(shadow: ShadowRoot): () => void {
	let mirrored: readonly CSSStyleSheet[] = [];
	let planned = false;
	const mirror = () => {
		planned = false;
		const next = pageSheets();
		const own = shadow.adoptedStyleSheets.filter((sheet) => !mirrored.includes(sheet));
		if (next.length === mirrored.length && next.every((sheet, at) => sheet === mirrored[at])) return;
		mirrored = next;
		// The page's first, so the editor's own rules win where both say.
		shadow.adoptedStyleSheets = [...next.filter((sheet) => !own.includes(sheet)), ...own];
	};
	const plan = () => {
		if (planned) return;
		planned = true;
		queueMicrotask(mirror);
	};
	mirror();
	const changes = new MutationObserver(plan);
	changes.observe(document.head, { childList: true, subtree: true, characterData: true, attributes: true });
	// A linked sheet's rules come once it loads.
	document.head.addEventListener("load", plan, true);
	return () => {
		changes.disconnect();
		document.head.removeEventListener("load", plan, true);
		const own = shadow.adoptedStyleSheets.filter((sheet) => !mirrored.includes(sheet));
		mirrored = [];
		shadow.adoptedStyleSheets = own;
	};
}
