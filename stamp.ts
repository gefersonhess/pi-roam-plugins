// A text's stamp: a fingerprint saying whether a file's text is still the one read or written. Two 32-bit FNV-1a
// hashes of the UTF-16 code units (different offsets) and the length: equal texts always give equal stamps; a change
// giving the same stamp is too unlikely to plan for in notes a person types.

/** The stamp of `text`. */
export function stampOf(text: string): string {
	let a = 0x811c9dc5;
	let b = 0x01000193;
	for (let i = 0; i < text.length; i++) {
		const unit = text.charCodeAt(i);
		a = Math.imul(a ^ unit, 0x01000193) >>> 0;
		b = Math.imul(b ^ unit, 0x811c9dc5 | 1) >>> 0;
	}
	return `${text.length.toString(36)}-${a.toString(36)}-${b.toString(36)}`;
}
