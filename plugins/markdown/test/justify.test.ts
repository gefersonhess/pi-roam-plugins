// The preview's justified text, in a page: which text the browser lines up at both edges, and the setting that stops it.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { BROWSER_SKIP } from "@earendil-works/pi-roam/v1/testing";
import { folderNamed, homeWith, stage, WINDOW } from "../../../shots/stage.ts";

const LONG = "The sunny corner takes the tomatoes first because they need the most light of all the plants. ".repeat(6);

const NOTE = `# Plan

${LONG}

- ${LONG}

  ## Nested

  \`\`\`text
  code
  \`\`\`

> ${LONG}

<p align="right">Signed</p>

| Bed | Plants |
| :--- | ---: |
| ${LONG} | Basil |
`;

const ALIGNED = `Object.fromEntries(Object.entries({
	paragraph: "article p:not(li p, blockquote p, [align])",
	item: "article li",
	quote: "article blockquote p",
	heading: "article h1",
	nested: "article li h2",
	code: "article li pre",
	placed: "article p[align]",
	cell: "article td",
	number: "article td:last-child",
}).map(([name, selector]) => {
	const found = document.querySelector("[data-markdown-editor]").querySelector(selector);
	return [name, found && getComputedStyle(found).textAlign];
}))`;

it("the preview justifies paragraphs and lists until the setting is off", { skip: BROWSER_SKIP }, async (t) => {
	const folder = await folderNamed(t, "justify");
	await writeFile(join(folder, "plan.md"), NOTE);
	const at = await stage(t, "markdown", { viewport: { ...WINDOW, width: 1440, height: 900 } });
	const { session, open } = await homeWith(at, "Garden", ["Wrote `/tmp/justify/plan.md`, all done."], folder);
	await open(await session("Plan"));
	await at.say("Write it.", "all done.");
	await at.press('[data-file-chip="name"]');
	await at.browser.wait("document.querySelector('[data-markdown-editor] article td')");
	const others = {
		heading: "start",
		nested: "start",
		code: "start",
		placed: "-webkit-right",
		cell: "start",
		number: "end",
	};
	assert.deepEqual(await at.browser.evaluate(ALIGNED), {
		paragraph: "justify",
		item: "justify",
		quote: "justify",
		...others,
	});
	const note = (await at.browser.evaluate("location.pathname")) as string;
	await at.page.open(`${note}?modal=pi.chrome.me/preferences`);
	await at.press('[data-preference-choice="gefersonhess.markdown.justify"]');
	await at.browser.wait("document.querySelector('[role=menuitemradio]')");
	await at.browser.evaluate(
		"[...document.querySelectorAll('[role=menuitemradio]')].find((e) => e.innerText.trim() === 'Off').click()",
	);
	await at.browser.wait(`(${ALIGNED}).paragraph === "start"`);
	assert.deepEqual(await at.browser.evaluate(ALIGNED), {
		paragraph: "start",
		item: "start",
		quote: "start",
		...others,
	});
});
