import assert from "node:assert/strict";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { it } from "node:test";
import { BACKGROUND_CONTEXT as context } from "@earendil-works/pi-roam/v1";
import { MyPreferences } from "@earendil-works/pi-roam/v1/preferences";
import { VaultRootPath } from "../plugins/vault/preferences.ts";
import { folderNamed, homeWith, pluginFolder, stage, WINDOW } from "./stage.ts";

/** A made-up vault: a garden club's notes. */
const NOTES: Record<string, string> = {
	"tasks/order-seeds.md": `---
title: "Order seeds for spring"
type: task
status: in-progress
priority: high
dateCreated: "2027-03-01"
due: "2027-03-20"
tags: [task, garden]
---

# Order seeds for spring
`,
	"tasks/fix-the-fence.md": `---
title: "Fix the north fence"
type: task
status: open
priority: medium
dateCreated: "2027-03-02"
tags: [task, repairs]
---

# Fix the north fence
`,
	"tasks/compost-bins.md": `---
title: "Build two compost bins"
type: task
status: waiting
priority: low
dateCreated: "2027-02-20"
tags: [task, garden, compost]
---

# Build two compost bins
`,
	"tasks/water-rota.md": `---
title: "Write the summer watering rota"
type: task
status: open
priority: high
dateCreated: "2027-03-05"
scheduled: "2027-05-01"
tags: [task, volunteers]
---

# Write the summer watering rota
`,
	"tasks/tool-shed.md": `---
title: "Sort out the tool shed"
type: task
status: draft
dateCreated: "2027-03-06"
tags: [task]
---

# Sort out the tool shed
`,
	"tasks/plant-sale.md": `---
title: "Plan the plant sale"
type: task
status: blocked
priority: medium
dateCreated: "2027-03-04"
tags: [task, events]
---

# Plan the plant sale
`,
	"meetings/2027-03-03-spring-planning.md": `---
title: "Spring planning"
type: meeting
date: "2027-03-03"
tags: [garden, volunteers]
attendees: [Ana, Ben, Chloe]
---

# Spring planning

## Key Points

- The south beds get tomatoes this year.

## Decisions

- Seeds come from the local co-op.

## Action Items

- [ ] Ben to ask the co-op for a bulk price
- [ ] Chloe to draft the volunteer sign-up sheet
- [x] Ana to book the hall
`,
	"notes/soil-tests.md": `---
title: "Soil test results"
type: note
tags: [garden, soil]
source: "garden.org:12-30"
org_tags: [garden, reference]
org_sections: [{"heading": "Soil tests", "line": 12, "timestamp": "<2026-10-04 Sun>"}]
---

# Soil test results

The east beds need lime.

${Array.from({ length: 60 }, (_, i) => `Bed ${i + 1}: pH ${(6 + (i % 10) / 10).toFixed(1)}, needs ${i % 3 === 0 ? "lime" : "nothing"}.`).join("\n\n")}
`,
	"notes/volunteers.md": `---
title: "Volunteer list"
type: note
tags: [volunteers]
---

# Volunteer list
`,
};

it("the vault's dashboard, its matrix, its tags, and a note beside a session", async (t) => {
	const vault = await folderNamed(t, "garden-club");
	for (const [path, text] of Object.entries(NOTES)) {
		await mkdir(dirname(join(vault, path)), { recursive: true });
		await writeFile(join(vault, path), text);
	}

	const at = await stage(t, "vault", {
		more: [pluginFolder("markdown"), pluginFolder("vim")],
		viewport: { ...WINDOW, width: 1440, height: 860 },
	});
	await at.browser.colorScheme("light");
	await (await at.page.server.client(at.page.as, context)).root(async (ctx) => {
		const mine = await ctx.get(MyPreferences, { key: VaultRootPath.name });
		await mine.set({ version: 1, value: vault }, ctx);
	}, context);

	const key = (k: string, code: string, modifiers = 0) =>
		["keyDown", "keyUp"].reduce(
			(done, type) => done.then(() => at.browser.call("Input.dispatchKeyEvent", { type, key: k, code, modifiers })),
			Promise.resolve() as Promise<unknown>,
		);
	await at.page.open("/?app=gefersonhess.vault.app");
	await at.reads("Order seeds for spring", "[data-vault-dashboard]");
	await at.reads("9 notes", "[data-vault-dashboard]");
	await at.shot("dashboard");

	// The dashboard's keys: the focus is on it; l moves to the next column, Space s moves its task to the next status.
	await at.browser.wait("document.activeElement?.matches('[data-vault-dashboard]')");
	const cursorOn = (path: string) =>
		at.browser.wait(
			`document.querySelector('[data-vault-dashboard] [data-cursor]')?.dataset.path === ${JSON.stringify(path)}`,
		);
	await cursorOn("tasks/tool-shed.md");
	// The Vim plugin's jump hints work over the dashboard too, and Esc puts them away.
	await key("f", "KeyF");
	await at.browser.wait("document.querySelector('[data-vim-hints]') !== null");
	await key("Escape", "Escape");
	await at.browser.wait("document.querySelector('[data-vim-hints]') === null");
	await key("l", "KeyL");
	await cursorOn("tasks/water-rota.md");
	await key("j", "KeyJ");
	await cursorOn("tasks/fix-the-fence.md");
	await key(" ", "Space");
	await at.reads("Status: next", "[data-vault-keys]");
	await at.shot("keys", "[data-vault-dashboard]");
	await key("s", "KeyS");
	await at.browser.wait(
		"document.querySelector('[data-task=\"tasks/fix-the-fence.md\"]')?.closest('[data-status=\"in-progress\"]') !== null",
	);
	assert.match(await readFile(join(vault, "tasks/fix-the-fence.md"), "utf8"), /status: in-progress/);
	await cursorOn("tasks/fix-the-fence.md");

	await at.choose("Matrix");
	await at.reads("Do now", "[data-vault-dashboard]");
	await at.shot("matrix", "[data-vault-dashboard]");

	await at.choose("Actions");
	await at.reads("Ben to ask the co-op", "[data-vault-dashboard]");
	await at.shot("actions", "[data-vault-dashboard]");

	await at.choose("Tags");
	await at.press('[data-tag="garden"]');
	await at.reads("org_tags", "[data-vault-dashboard]");
	await at.shot("tags", "[data-vault-dashboard]");

	// A note's chat: its session, working in the vault's folder, the note in the File pane beside it.
	await at.choose("Notes");
	// A note pressed in the app opens beside the dashboard in the Markdown editor, in Live, the focus in its text.
	await at.press('[data-note="notes/soil-tests.md"] button');
	await at.browser.wait("document.querySelector('[data-vault-preview] [data-markdown-editor]')");
	const shows = (view: string) =>
		`[...document.querySelectorAll('[data-vault-preview] [aria-pressed=true], [data-vault-preview] [aria-checked=true], [data-vault-preview] [aria-selected=true]')].some((e) => e.textContent === '${view}')`;
	const noteText =
		"(document.querySelector('[data-vault-preview] [role=textbox]')?.shadowRoot?.querySelector('.cm-content')?.innerText ?? '')";
	await at.browser.wait(`${shows("Live")} && ${noteText}.includes("The east beds need lime.")`);
	if (process.env.VAULT_DEBUG)
		for (let i = 0; i < 6; i++) {
			console.log(await at.browser.evaluate("(document.activeElement?.tagName ?? '') + ' ' + (document.activeElement?.className ?? '') + ' ' + (document.activeElement?.getAttribute('role') ?? '') + ' ' + (document.activeElement?.shadowRoot?.activeElement?.className ?? '')"));
			await new Promise((done) => setTimeout(done, 300));
		}
	await at.browser.wait("document.activeElement?.matches('[data-vault-preview] [role=textbox]')");
	await at.shot("preview");
	// Esc goes to Read, where the note's own leader takes keys: Space v b for Both, its next keys shown meanwhile.
	await key("Escape", "Escape");
	await at.browser.wait(`${shows("Read")} && document.activeElement?.matches('[data-vault-preview] article')`);
	await key(" ", "Space");
	await at.reads("Outline", "[data-markdown-leader]");
	await key("v", "KeyV");
	await at.reads("Both", "[data-markdown-leader]");
	await at.shot("leader", "[data-vault-preview]");
	await key("b", "KeyB");
	await at.browser.wait(`${shows("Both")} && document.activeElement?.matches('[data-vault-preview] [role=textbox]')`);
	// In the text without Vim, Space types: Esc goes back to Read, i to Live.
	await key("Escape", "Escape");
	await at.browser.wait(`${shows("Read")} && document.activeElement?.matches('[data-vault-preview] article')`);
	await key("i", "KeyI");
	await at.browser.wait(`document.activeElement?.matches('[data-vault-preview] [role=textbox]') && ${shows("Live")}`);
	// Pi's leader, Ctrl+Space (the Vim plugin's), works from inside the note too: Ctrl+Space h, back to the dashboard.
	await key(" ", "Space", 2);
	await key("h", "KeyH");
	await at.browser.wait(
		"document.activeElement?.closest('[data-vault-dashboard]') !== null || document.activeElement?.querySelector('[data-vault-dashboard]') !== null",
	);

	await at.press('[data-note="notes/soil-tests.md"] [data-vault-chat]');
	await at.browser.wait("location.pathname.includes('~side/pi.files.file')");
	await at.reads("Note: soil-tests");
	await at.browser.wait("document.querySelector('[data-markdown-editor], [data-files-viewers]')");
	await at.shot("chat");

	// The Vault pane in a session of the garden club's project.
	const { session, open } = await homeWith(at, "Garden club", ["Done."], vault);
	await open(await session("Weekly review"));
	await at.page.open(
		`${new URL(await at.browser.evaluate("location.href")).pathname}/-/~side/gefersonhess.vault.pane?app=pi.coding.app`,
	);
	await at.reads("Order seeds for spring", "[data-vault-pane]");
	await at.shot("pane");

	// A note pressed in the pane opens in the File pane with the focus in it; Esc to Read, where j scrolls it.
	await at.press("[data-vault-pane] [role=tab]:nth-child(4)");
	await at.press('[data-vault-pane] [data-note="notes/soil-tests.md"] button');
	await at.browser.wait("document.activeElement?.matches('[data-markdown-editor] [role=textbox]')");
	await key("Escape", "Escape");
	await at.browser.wait("document.activeElement?.matches('[data-markdown-editor] article')");
	const scrolled =
		"(() => { const e = document.activeElement; for (let a = e.parentElement; a; a = a.parentElement) { const o = getComputedStyle(a).overflowY; if ((o === 'auto' || o === 'scroll') && a.scrollHeight > a.clientHeight) return a.scrollTop; } return document.scrollingElement.scrollTop; })()";
	const before = (await at.browser.evaluate(scrolled)) as number;
	await key("j", "KeyJ");
	await at.browser.wait(`${scrolled} > ${before}`);

	// A write: an action item ticked in the pane is ticked in its meeting note, the rest of the note as it was.
	await at.choose("Actions");
	await at.press('[data-vault-pane] input[type="checkbox"]');
	await at.reads("1 open action", "[data-vault-pane]");
	const meeting = await readFile(join(vault, "meetings/2027-03-03-spring-planning.md"), "utf8");
	assert.equal(meeting, NOTES["meetings/2027-03-03-spring-planning.md"]?.replace("- [ ] Ben", "- [x] Ben"));
});
