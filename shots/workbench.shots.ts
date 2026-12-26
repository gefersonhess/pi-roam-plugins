import { it } from "node:test";
import { homeWith, stage, WINDOW } from "./stage.ts";

const PROMPT =
	"Can we make the conversation column wider, stretch prompts across the keylines, quiet the code blocks, and shorten verbose file links?";

const ANSWER = [
	"Updated `plugins/workbench/workbench.css` and `plugins/workbench/src/short-file-label.ts`, and wired the observer in `plugins/workbench/web.tsx`:",
	"",
	"- **Wide column:** expands the transcript and composer to use `96%` of the pane width.",
	"- **Full-width prompts:** stretches your messages across the column with an accent left border.",
	"- **Quiet code fences & inline file links:** replaces boxed code backgrounds with top/bottom rules and shortens file chips to their filename.",
	"",
	"```css",
	'[data-transcript-user="own"] > [class*="bubble"] {',
	"	inline-size: 100% !important;",
	"	border-inline-start: 3.5px solid var(--semantic-color-focus-ring) !important;",
	"}",
	"```",
].join("\n");

it("workbench layout and compact inline file links", async (t) => {
	const at = await stage(t, "workbench", { viewport: { ...WINDOW, width: 1120, height: 720 } });
	const { session, open } = await homeWith(at, "Workbench", [ANSWER]);
	await open(await session("Pi Roam Workbench layout"));
	await at.say(PROMPT, "shortens file chips to their filename.");
	await at.browser.wait('document.querySelector(\'[data-file-chip="name"][data-short-label="workbench.css"]\')');
	await at.shot("workbench");
});
