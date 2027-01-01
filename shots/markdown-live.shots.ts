import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { VimMode } from "../plugins/markdown/preferences.ts";
import { folderNamed, homeWith, stage, WINDOW } from "./stage.ts";

const NOTE = `---
status: in progress
tags: [garden]
---

# Spring garden plan

Beds go in the **sunny corner** first, see [[Soil test results|the soil tests]] and #garden notes.

## Beds

| Bed | Plants | Water |
| :--- | :--- | :--- |
| South | Tomatoes, basil | Daily |
| East | Lettuce, radish | Every 2 days |

## To do

- [x] Order seeds
- [ ] Build the raised bed
- Water the ==seedlings== with *care*

> [!tip] Frost
> Start the tomatoes indoors six weeks before the last frost.

---

![[sprout.png]]

\`\`\`mermaid
graph LR
  Seeds --> Beds --> Harvest
\`\`\`

Read more on [the club's site](https://example.org/garden).
`;

/** A small green picture (a PNG of 24 by 24). */
const SPROUT = Buffer.from(
	"iVBORw0KGgoAAAANSUhEUgAAABgAAAAYCAIAAABvFaqvAAAAH0lEQVR4nGOwWRBAFcQwatCoQaMGjRo0atCoQQNvEAAlMqMfX2W4hQAAAABJRU5ErkJggg==",
	"base64",
);

const ANSWER = "I wrote the plan to `/tmp/garden-live/plan.md`.";

/** The editor's text as it shows: what the shadow root draws, the revealed line's marks included. */
const SHOWN =
	"document.querySelector('[data-markdown-editor] [role=textbox]')?.shadowRoot?.querySelector('.cm-content')?.innerText ?? ''";

it("Live: the note drawn as it reads, the cursor's line as written, the blocks drawn", async (t) => {
	const folder = await folderNamed(t, "garden-live");
	const file = join(folder, "plan.md");
	await writeFile(file, NOTE);
	// A vault, as Obsidian's: its picture kept in another folder, named by its name alone.
	await mkdir(join(folder, ".obsidian"));
	await mkdir(join(folder, "assets", "pictures"), { recursive: true });
	await writeFile(join(folder, "assets", "pictures", "sprout.png"), SPROUT);

	const at = await stage(t, "markdown", { viewport: { ...WINDOW, width: 1440, height: 900 } });
	await at.browser.colorScheme("light");
	const { session, open } = await homeWith(at, "Garden", [ANSWER], folder);
	await open(await session("Spring garden plan"));
	await at.say("Write the garden plan as a note.", "plan.md");
	await at.press('[data-file-chip="name"]');
	await at.browser.wait("document.querySelector('[data-markdown-editor]')");

	const key = (k: string, code: string, modifiers = 0) =>
		["keyDown", "keyUp"].reduce(
			(done, type) =>
				done.then(() =>
					at.browser.call("Input.dispatchKeyEvent", {
						type,
						key: k,
						code,
						modifiers,
						...(type === "keyDown" && k.length === 1 ? { text: k } : {}),
					}),
				),
			Promise.resolve() as Promise<unknown>,
		);
	const selected = (view: string) =>
		`[...document.querySelectorAll('[data-markdown-editor] [aria-pressed=true], [data-markdown-editor] [aria-checked=true], [data-markdown-editor] [aria-selected=true]')].some((e) => e.textContent === '${view}')`;

	// 1. It opens in Live: marks hidden, the table and the diagram drawn.
	await at.browser.wait(selected("Live"));
	await at.browser.wait(`(${SHOWN}).includes("Spring garden plan")`);
	const shown = (await at.browser.evaluate(SHOWN)) as string;
	assert.ok(!shown.includes("# Spring garden plan"), "the heading's # is hidden");
	assert.ok(!shown.includes("**sunny corner**"), "the bold marks are hidden");
	assert.ok(!shown.includes("| Bed |"), "the table is drawn");
	assert.ok(!shown.includes("[[Soil test results"), "the wikilink shows its alias");
	await at.shot("live");

	// 2. The cursor's line shows as written.
	await at.browser.evaluate(
		"document.querySelector('[data-markdown-editor] [role=textbox]').shadowRoot.querySelector('.cm-content').focus()",
	);

	// 3. A checkbox press ticks it in the file.
	const inEditor = (selector: string) =>
		`document.querySelector('[data-markdown-editor] [role=textbox]').shadowRoot.querySelector(${JSON.stringify(selector)})`;
	const pressIn = async (selector: string) => {
		const { x, y } = (await at.browser.evaluate(
			`(() => { const r = ${inEditor(selector)}.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`,
		)) as { x: number; y: number };
		for (const type of ["mousePressed", "mouseReleased"])
			await at.browser.call("Input.dispatchMouseEvent", { type, x, y, button: "left", clickCount: 1 });
	};
	await pressIn("input.md-live-checkbox:not(:checked)");
	const saved = async () => readFile(file, "utf8");
	for (let i = 0; i < 40 && !(await saved()).includes("- [x] Build the raised bed"); i++)
		await new Promise((done) => setTimeout(done, 100));
	assert.ok((await saved()).includes("- [x] Build the raised bed"), "the checkbox ticked the file");

	// The picture, found in the vault by its name, as Obsidian finds it.
	await at.browser.wait(`${inEditor("img.md-live-picture, .md-live-picture img")}?.naturalWidth > 0`);

	// 4. The lower half: callout, rule, diagram, link.
	await at.browser.evaluate(
		"document.querySelector('[data-markdown-editor] [role=textbox]').scrollIntoView({ block: 'end' })",
	);
	await at.browser.evaluate(
		`(() => { let e = ${inEditor(".cm-content")}; for (let a = document.querySelector('[data-markdown-editor]'); a; a = a.parentElement) if (a.scrollHeight > a.clientHeight + 4 && getComputedStyle(a).overflowY !== 'visible') { a.scrollTop = a.scrollHeight; return; } })()`,
	);
	await new Promise((done) => setTimeout(done, 800));
	await at.shot("live-blocks");

	// 5. Without Vim, Esc goes to Read; i back to Live.
	await key("Escape", "Escape");
	await at.browser.wait(`${selected("Read")} && document.activeElement?.matches('[data-markdown-editor] article')`);
	await key("i", "KeyI");
	await at.browser.wait(selected("Live"));

	// 6. With Vim: j and k move the cursor; the line it is on shows as written, a table it enters too.
	await (await at.page.server.client(at.page.as, context)).root(async (ctx) => {
		const mine = await ctx.get(MyPreferences, { key: VimMode.name });
		await mine.set({ version: 1, value: "vim" }, ctx);
	}, context);
	await at.browser.wait(`${inEditor(".cm-fat-cursor, .cm-vimMode")} !== null`);
	await key("g", "KeyG");
	await key("g", "KeyG");
	const shownNow = async () => (await at.browser.evaluate(SHOWN)) as string;
	for (let i = 0; i < 40 && !(await shownNow()).includes("| Bed |"); i++) await key("j", "KeyJ");
	assert.ok((await shownNow()).includes("| Bed |"), "j into the table shows it as written");
	assert.ok(!(await shownNow()).includes("# Spring garden plan"), "the heading above is drawn again");
	await at.shot("live-revealed");
	for (let i = 0; i < 6; i++) await key("j", "KeyJ");
	assert.ok(!(await shownNow()).includes("| Bed |"), "past the table it is drawn again");
	// The leader in Vim's Normal mode: Space v r to Read.
	await key(" ", "Space");
	await key("v", "KeyV");
	await key("r", "KeyR");
	await at.browser.wait(selected("Read"));
});
