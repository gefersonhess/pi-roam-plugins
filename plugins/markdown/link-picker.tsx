// What `[[` offers: the vault's notes (written as Obsidian's `[[path]]`), and Pi's own sessions, places and things (each a
// Markdown link to its address in this Pi, `/at/w/<id>`, without the host: it holds while the Pi's host or port
// changes, and `gd` opens it here). Pi's come
// from the `@` list's own sources (`MentionTypes`), asked as Cmd+K asks them: across the whole Pi.
import type { EditorView } from "@codemirror/view";
import type { JsonValue, WorkspaceId } from "@earendil-works/pi-roam/v1";
import { rankLabel } from "@earendil-works/pi-roam/v1/mentions";
import { useLinks, useMessageText, useRegistry } from "@earendil-works/pi-roam/v1/web";
import { type Found, MentionTypes, type SourceItem } from "@earendil-works/pi-roam/v1/web/mentions";
import { type ComponentType, useCallback, useMemo, useState } from "react";
import { Choices } from "./choices.tsx";
import styles from "./editor.module.css";
import { useSay } from "./say.ts";

/** How many of each kind the list shows. */
const SHOWN = 6;

/** The mention types whose things a note links to: sessions, places, and every kind of thing. */
const LINKED_TYPES = new Set(["pi.sessions.session", "pi.mentions.workspace"]);

type Props = {
	readonly view: EditorView;
	/** What was typed after `[[`. */
	readonly words: string;
	/** The session the editor is in. */
	readonly workspace: WorkspaceId;
	/** The vault's notes, by path below its root; `undefined` while read. */
	readonly notes: readonly string[] | undefined;
	readonly onChoose: (text: string) => void;
	readonly onClose: () => void;
};

/** One row of the list: what it says, the group it is in, and the text it writes. */
type Row = {
	readonly key: string;
	readonly label: string;
	readonly hint: string;
	readonly text: string;
	readonly score: number;
};

/** The links that fit what was typed (see the file's head). */
export function LinkPicker({ view, words, workspace, notes, onChoose, onClose }: Props) {
	const { t } = useSay();
	const text = useMessageText();
	const types = useRegistry(MentionTypes);
	const links = useLinks();
	const [found, setFound] = useState<ReadonlyMap<string, Found<JsonValue>>>(new Map());
	const sources = useMemo(
		() =>
			[...(types?.values() ?? [])]
				.map(({ value }) => value)
				.filter((entry) => entry.page.source !== undefined)
				.filter((entry) => entry.group === "things" || LINKED_TYPES.has(entry.type.name)),
		[types],
	);
	const reportTo = useCallback(
		(name: string) => (report: Found<JsonValue>) =>
			setFound((was) => {
				const next = new Map(was);
				next.set(name, report);
				return next;
			}),
		[],
	);
	const reporters = useMemo(
		() => new Map(sources.map((entry) => [entry.type.name, reportTo(entry.type.name)])),
		[sources, reportTo],
	);
	const query = words.trim();
	const noteRows: Row[] = (notes ?? [])
		.map((path) => ({ path, score: rankLabel(query, path.replace(/\.(md|markdown)$/i, "")) }))
		.filter(({ score }) => score > 0)
		.sort((a, b) => b.score - a.score || a.path.length - b.path.length)
		.slice(0, SHOWN)
		.map(({ path, score }) => {
			const name = path.replace(/\.(md|markdown)$/i, "");
			const label = name.split("/").at(-1) ?? name;
			// Ranked by the note's own name first: a word of it typed beats letters somewhere in its folders.
			return {
				key: `note:${path}`,
				label,
				hint: path,
				text: `[[${name}]]`,
				score: Math.max(score, rankLabel(query, label)),
			};
		});
	const piRows: Row[] = sources.flatMap((entry) => {
		const report = found.get(entry.type.name);
		if (report === undefined || report.query !== query) return [];
		const group = text(entry.page.title);
		return [...report.items]
			.sort((a, b) => b.score - a.score)
			.slice(0, SHOWN)
			.flatMap((item: SourceItem<JsonValue>) => {
				const opened = entry.page.open?.(item.subject, item.label, { workspace });
				if (opened?.kind !== "target") return [];
				// Its address in this Pi without the host: the ids never change, the host and port may.
				const url = new URL(links.href(opened.target, opened.to), window.location.href);
				const href = url.pathname;
				const label = item.label.replace(/[[\]]/g, "");
				const key = `${entry.type.name}:${item.key}`;
				return [{ key, label, hint: group, text: `[${label}](${href})`, score: item.score }];
			});
	});
	// Notes and Pi's things on one scale (`rankLabel`'s): the best match first, whichever it is.
	const rows = [...noteRows, ...piRows].sort((a, b) => b.score - a.score);
	return (
		<>
			{sources.map((entry) => {
				const Source = entry.page.source as ComponentType<{
					query: string;
					where: { workspace: WorkspaceId };
					scope: { workspace: WorkspaceId };
					base: boolean;
					purpose: "open";
					report: (found: Found<JsonValue>) => void;
				}>;
				const report = reporters.get(entry.type.name);
				return report === undefined ? null : (
					<Source
						base
						key={entry.type.name}
						purpose="open"
						query={query}
						report={report}
						scope={{ workspace }}
						where={{ workspace }}
					/>
				);
			})}
			{rows.length === 0 && <p className={styles.hint}>{t(notes === undefined ? "linksLoading" : "linksNone")}</p>}
			<Choices
				choices={rows.map((row) => ({
					key: row.key,
					face: (
						<>
							<span className={styles.cut}>{row.label}</span>
							<small className={styles.cut}>{row.hint}</small>
						</>
					),
					choose: () => onChoose(row.text),
				}))}
				label={t("links")}
				onClose={onClose}
				view={view}
			/>
		</>
	);
}
