import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { it } from "node:test";
import { folderNamed, homeWith, stage, WINDOW } from "./stage.ts";

const NOTE = `---
status: in progress
priority: high
tags: [garden, spring]
due: 2027-04-12
---

# Spring garden plan

Beds go in the sunny corner first. **Tomatoes** need the most light, so they get the south bed.

## Beds

| Bed | Plants | Water |
| :--- | :--- | :--- |
| South | Tomatoes, basil | Daily |
| East | Lettuce, radish | Every 2 days |
| Shade | Mint, parsley | Twice a week |

## To do

- [x] Order seeds
- [ ] Build the raised bed
- [ ] Set up drip watering

> Start the tomatoes indoors six weeks before the last frost.
`;

const ANSWER = "I wrote the plan to `/tmp/garden/plan.md`, with a bed table and a to-do list.";

it("the editor with editable properties beside a session", async (t) => {
	const folder = await folderNamed(t, "garden");
	await writeFile(join(folder, "plan.md"), NOTE);

	const at = await stage(t, "markdown", { viewport: { ...WINDOW, width: 1440, height: 900 } });
	await at.browser.colorScheme("light");
	const { session, open } = await homeWith(at, "Garden", [ANSWER], folder);
	await open(await session("Spring garden plan"));
	await at.say("Write the garden plan as a note.", "a to-do list.");
	await at.press('[data-file-chip="name"]');

	// Switch from Pi Roam's rendered view to the Markdown editor if needed.
	await at.reads("text/markdown");
	if (!(await at.browser.evaluate("Boolean(document.querySelector('[data-markdown-editor]'))"))) {
		await at.press("[data-files-viewers]");
		await at.browser.wait(
			`[...document.querySelectorAll("[role=menuitemradio]")].some((e) => e.innerText.trim() === "Editor")`,
		);
		await at.browser.evaluate(
			`[...document.querySelectorAll("[role=menuitemradio]")].find((e) => e.innerText.trim() === "Editor").click()`,
		);
	}
	await at.browser.wait("document.querySelector('[data-markdown-editor]')");
	await at.reads("64 words", "[data-markdown-editor]");
	await at.shot("editor");
});
