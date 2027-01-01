// Where Live's pictures show from (`live-shared.ts`'s `LIVE_HOST.pictureUrl`): a picture the note names is a file on
// the note's machine, found as Obsidian finds it (the server's `locate`), shown through a download address the files
// plugin signs for it (`Files.download`); a web address shows as it is.

/** What a picture's name is: a web address to show as it is, or a path on the note's machine. */
export type PictureAt =
	| { readonly kind: "web"; readonly url: string }
	| { readonly kind: "file"; readonly path: string };

/**
 * Picture `path` as the note at `note` names it (`images/a.png`, `../a.png`, `/home/me/a.png`, `a%20b.png`): a relative
 * path is read from the note's folder; `undefined` where there's no picture to show (nothing named, another scheme).
 */
export function pictureAt(note: string, path: string): PictureAt | undefined {
	const named = path.trim();
	if (named === "") return undefined;
	if (/^(https?:|data:image\/)/i.test(named)) return { kind: "web", url: named };
	// Another scheme (`file:`, `obsidian:`…) isn't read from here.
	if (/^[a-z][a-z0-9+.-]*:/i.test(named)) return undefined;
	let decoded: string;
	try {
		decoded = decodeURIComponent(named);
	} catch {
		decoded = named;
	}
	const names: string[] = decoded.startsWith("/") ? [] : note.split("/").slice(0, -1);
	for (const name of decoded.split("/")) {
		if (name === "" || name === ".") continue;
		if (name === "..") names.pop();
		else names.push(name);
	}
	const parts = names.filter((name) => name !== "");
	return parts.length === 0 ? undefined : { kind: "file", path: `/${parts.join("/")}` };
}
