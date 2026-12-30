// Jira's wiki markup (what a ```jira block holds: a ticket's description to paste into Jira) as Markdown, so the preview
// shows it as Jira would: headings, bold and italic, monospace, links, nested lists, tables, code, quotes and rules.
// What it doesn't know stays as written.

/** `jira` (Jira wiki markup) as Markdown. */
export function jiraToMarkdown(jira: string): string {
	const out: string[] = [];
	const lines = jira.replace(/\r\n?/g, "\n").split("\n");
	let fence: string | undefined;
	let quote = false;
	for (let i = 0; i < lines.length; i++) {
		const line = lines[i] ?? "";
		// {code}, {code:lang}, {noformat}: verbatim to their end.
		if (fence !== undefined) {
			const end = line.indexOf(fence === "noformat" ? "{noformat}" : "{code}");
			if (end === -1) out.push(line);
			else {
				if (end > 0) out.push(line.slice(0, end));
				out.push("```");
				fence = undefined;
			}
			continue;
		}
		const opened = /^\s*\{(code|noformat)(?::([^}|]*))?(?:\|[^}]*)?\}(.*)$/.exec(line);
		if (opened !== null) {
			fence = opened[1] === "noformat" ? "noformat" : "code";
			const language =
				(opened[2] ?? "")
					.split("|")[0]
					?.replace(/^title=.*/, "")
					.trim() ?? "";
			out.push(`\`\`\`${language}`);
			const rest = opened[3] ?? "";
			const end = rest.indexOf(fence === "noformat" ? "{noformat}" : "{code}");
			if (end !== -1) {
				if (end > 0) out.push(rest.slice(0, end));
				out.push("```");
				fence = undefined;
			} else if (rest !== "") out.push(rest);
			continue;
		}
		if (/^\s*\{quote\}\s*$/.test(line)) {
			quote = !quote;
			continue;
		}
		const converted = blockOf(line);
		out.push(quote && converted !== "" ? `> ${converted}` : quote ? ">" : converted);
	}
	if (fence !== undefined) out.push("```");
	return tablesSeparated(out).join("\n");
}

/** One line of markup as Markdown: headings, quotes, rules, lists and table rows, with inline markup inside. */
function blockOf(line: string): string {
	const heading = /^\s*h([1-6])\.\s+(.*)$/.exec(line);
	if (heading !== null) return `${"#".repeat(Number(heading[1]))} ${inline(heading[2] ?? "")}`;
	const quoted = /^\s*bq\.\s+(.*)$/.exec(line);
	if (quoted !== null) return `> ${inline(quoted[1] ?? "")}`;
	if (/^\s*-{4,}\s*$/.test(line)) return "---";
	const item = /^\s*([*#]+|-)\s+(.*)$/.exec(line);
	if (item !== null) {
		const marks = item[1] ?? "";
		const numbered = marks.endsWith("#");
		return `${"   ".repeat(marks.length - 1)}${numbered ? "1." : "-"} ${inline(item[2] ?? "")}`;
	}
	const header = /^\s*\|\|(.*)\|\|\s*$/.exec(line);
	if (header !== null) return `| ${(header[1] ?? "").split("||").map(cell).join(" | ")} |\uE002`;
	const row = /^\s*\|(.*)\|\s*$/.exec(line);
	if (row !== null)
		return `| ${splitCells(row[1] ?? "")
			.map(cell)
			.join(" | ")} |`;
	return inline(line);
}

/** A row's cells, split at `|` outside links (`[text|url]` keeps its bar). */
function splitCells(inside: string): string[] {
	const cells: string[] = [];
	let depth = 0;
	let start = 0;
	for (let i = 0; i < inside.length; i++) {
		const char = inside[i];
		if (char === "[") depth++;
		else if (char === "]") depth = Math.max(0, depth - 1);
		else if (char === "|" && depth === 0) {
			cells.push(inside.slice(start, i));
			start = i + 1;
		}
	}
	cells.push(inside.slice(start));
	return cells;
}

/** A table cell's markup as Markdown, with its bars escaped. */
const cell = (text: string) => inline(text.trim()).replace(/\|/g, "\\|");

/** After each header row (marked with a private character), the separator row Markdown needs. */
function tablesSeparated(lines: readonly string[]): string[] {
	return lines.flatMap((line) => {
		if (!line.endsWith("\uE002")) return [line];
		const header = line.slice(0, -1);
		const count = splitCells(header.slice(1, -1)).length;
		return [header, `|${" --- |".repeat(count)}`];
	});
}

/** Inline markup as Markdown: monospace, links, bold, italic, strikethrough, colours and line breaks. */
export function inline(text: string): string {
	// Monospace first: what is inside stays as written.
	const kept: string[] = [];
	const keep = (markdown: string) => {
		kept.push(markdown);
		return `\uE000${kept.length - 1}\uE000`;
	};
	let out = text.replace(/\{\{(.+?)\}\}/g, (_, code: string) => keep(`\`${code}\``));
	out = out.replace(/\[([^\]|]+)\|([^\]]+)\]/g, (_, label: string, url: string) =>
		keep(`[${label.trim()}](${url.trim()})`),
	);
	out = out.replace(/\[((?:https?|mailto):[^\]\s]+)\]/g, (_, url: string) => keep(`<${url}>`));
	out = out.replace(/\{color(?::[^}]*)?\}/g, "");
	out = out.replace(/(^|[^\w*])\*(?=\S)([^*\n]*?\S)\*(?=$|[^\w*])/g, "$1**$2**");
	out = out.replace(/(^|[^\w_])_(?=\S)([^_\n]*?\S)_(?=$|[^\w_])/g, "$1*$2*");
	out = out.replace(/(^|[\s(])-(?=\S)([^-\n]*?\S)-(?=$|[\s).,;:!?])/g, "$1~~$2~~");
	out = out.replace(/\\\\\s*/g, "  \n");
	return out.replace(/\uE000(\d+)\uE000/g, (_, index: string) => kept[Number(index)] ?? "");
}
