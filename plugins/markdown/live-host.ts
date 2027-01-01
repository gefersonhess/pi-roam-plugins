// Where Live's pictures show from (`live-shared.ts`'s `LIVE_HOST.pictureUrl`): a picture the note names, read off the
// machine the note is on through the files plugin's download route (`where.ts`), as the File pane downloads a file.
import type { Where } from "./where.ts";

/** The files plugin's download route. */
const DOWNLOAD = "/x/pi.files/download";

/**
 * The address picture `path` (as the note names it: `images/a.png`, `../a.png`, `/home/me/a.png`, `a%20b.png`) shows
 * from, for the note at `note` (a path on `where`'s machine): a relative path is read from the note's folder. A web
 * address shows as it is; `undefined` where there's no picture to show.
 */
export function pictureUrlFor(where: Where, note: string, path: string): string | undefined {
	const named = path.trim();
	if (named === "") return undefined;
	if (/^(https?:|data:image\/)/i.test(named)) return named;
	// Another scheme (`file:`, `obsidian:`…) isn't read from here.
	if (/^[a-z][a-z0-9+.-]*:/i.test(named)) return undefined;
	let decoded: string;
	try {
		decoded = decodeURIComponent(named);
	} catch {
		decoded = named;
	}
	const folder = note.split("/").slice(0, -1);
	const names: string[] = decoded.startsWith("/") ? [] : [...folder];
	for (const name of decoded.split("/")) {
		if (name === "" || name === ".") continue;
		if (name === "..") names.pop();
		else names.push(name);
	}
	const parts = names.filter((name) => name !== "");
	if (parts.length === 0) return undefined;
	return [DOWNLOAD, where.workspace, where.machine, ...parts]
		.map((part, at) => (at === 0 ? part : encodeURIComponent(part)))
		.join("/");
}
